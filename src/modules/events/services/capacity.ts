import { eq, inArray, sql } from "drizzle-orm";
import { db, t } from "~/core";
import { placesTaken } from "../capacity";
import { inventoryGroups } from "../schema/inventory-groups";
import { products } from "../schema/products";

/**
 * Claiming places of an event (#133). Every claim checks and takes the places in the same
 * SQLite transaction, so two buyers can never both get the last place. Server-only.
 */

/** Not enough places left for an order; the message says what is left. */
export class CapacityError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "CapacityError";
	}
}

export type CapacityTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface PlaceClaim {
	productId: string;
	quantity: number;
}

/**
 * Takes the places of `items` as sold or held inside `tx`, or throws `CapacityError` (the
 * caller's transaction then rolls back) when a product's stock or its pool's capacity would
 * be exceeded. Sales dates are not checked here: the checkout checks them when it starts.
 */
export function claimPlaces(
	tx: CapacityTx,
	items: readonly PlaceClaim[],
	as: "sold" | "held",
): void {
	const ids = [...new Set(items.map((i) => i.productId))];
	if (ids.length === 0) return;
	const rows = tx
		.select()
		.from(products)
		.where(inArray(products.id, ids))
		.all();
	const byId = new Map(rows.map((p) => [p.id, p]));

	const wanted = new Map<string, number>();
	for (const item of items)
		wanted.set(
			item.productId,
			(wanted.get(item.productId) ?? 0) + item.quantity,
		);

	const wantedByGroup = new Map<string, number>();
	for (const [productId, quantity] of wanted) {
		const product = byId.get(productId);
		if (!product) throw new CapacityError(`Product ${productId} not found`);
		if (product.maxQuantity > 0) {
			const left = product.maxQuantity - placesTaken(product);
			if (quantity > left)
				throw new CapacityError(
					t("events.service.productHasOnlyRemaining", {
						name: product.name,
						value: Math.max(0, left),
					}),
				);
		}
		wantedByGroup.set(
			product.inventoryGroupId,
			(wantedByGroup.get(product.inventoryGroupId) ?? 0) + quantity,
		);
	}

	for (const [groupId, quantity] of wantedByGroup) {
		const group = tx
			.select({ maxCapacity: inventoryGroups.maxCapacity })
			.from(inventoryGroups)
			.where(eq(inventoryGroups.id, groupId))
			.get();
		if (!group)
			throw new CapacityError(t("events.service.inventoryGroupNotFound"));
		const taken = tx
			.select({
				taken: sql<number>`COALESCE(SUM(${products.soldQuantity} + ${products.heldQuantity}), 0)`,
			})
			.from(products)
			.where(eq(products.inventoryGroupId, groupId))
			.get();
		const left = group.maxCapacity - Number(taken?.taken ?? 0);
		if (quantity > left)
			throw new CapacityError(
				t("events.service.onlySpotsRemaining", {
					remaining: Math.max(0, left),
				}),
			);
	}

	const column = as === "sold" ? products.soldQuantity : products.heldQuantity;
	for (const [productId, quantity] of wanted)
		tx.update(products)
			.set(
				as === "sold"
					? { soldQuantity: sql`${column} + ${quantity}` }
					: { heldQuantity: sql`${column} + ${quantity}` },
			)
			.where(eq(products.id, productId))
			.run();
}

/** Gives held places back (a checkout failed, expired or could not start). */
export function releaseHeld(
	tx: CapacityTx,
	items: readonly PlaceClaim[],
): void {
	for (const item of items)
		tx.update(products)
			.set({
				heldQuantity: sql`MAX(${products.heldQuantity} - ${item.quantity}, 0)`,
			})
			.where(eq(products.id, item.productId))
			.run();
}

/** Turns held places into sold ones (the checkout was paid). */
export function sellHeld(tx: CapacityTx, items: readonly PlaceClaim[]): void {
	for (const item of items)
		tx.update(products)
			.set({
				heldQuantity: sql`MAX(${products.heldQuantity} - ${item.quantity}, 0)`,
				soldQuantity: sql`${products.soldQuantity} + ${item.quantity}`,
			})
			.where(eq(products.id, item.productId))
			.run();
}

export const capacityService = {
	/** Takes places as sold at once (a free order), or throws `CapacityError`. */
	claimSold(items: readonly PlaceClaim[]): void {
		db.transaction((tx) => claimPlaces(tx, items, "sold"));
	},
};
