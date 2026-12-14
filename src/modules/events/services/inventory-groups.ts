import { eq, sql } from "drizzle-orm";
import { db, formatDate, t } from "~/core";
import { groupPlacesTaken } from "../capacity";
import {
	type InsertInventoryGroup,
	type InventoryGroup,
	insertInventoryGroupSchema,
	inventoryGroups,
	type UpdateInventoryGroup,
	updateInventoryGroupSchema,
} from "../schema/inventory-groups";
import { products } from "../schema/products";
import { tickets } from "../schema/tickets";
import { transactions } from "../schema/transactions";

export const inventoryGroupsService = {
	/** An event's inventory groups with their products. */
	async getByEventId(eventId: string): Promise<InventoryGroup[]> {
		return db.query.inventoryGroups.findMany({
			where: { eventId },
			with: { products: true },
		}) as any;
	},

	async getById(id: string): Promise<InventoryGroup | undefined> {
		return db.query.inventoryGroups.findFirst({
			where: { id },
			with: { products: true },
		}) as any;
	},

	async create(data: InsertInventoryGroup): Promise<InventoryGroup> {
		const parsed = insertInventoryGroupSchema.parse(data);
		const [result] = await db
			.insert(inventoryGroups)
			.values(parsed as any)
			.returning();
		return result;
	},

	/**
	 * Back to RSVP: removes the event's ticket groups and their products, but only while nothing
	 * was sold or handed out (no order, no ticket, team tickets included). False otherwise.
	 */
	async removeAllUnsold(eventId: string): Promise<boolean> {
		return db.transaction((tx) => {
			const ordered = tx
				.select({ id: transactions.id })
				.from(transactions)
				.where(eq(transactions.eventId, eventId))
				.limit(1)
				.all();
			const issued = tx
				.select({ id: tickets.id })
				.from(tickets)
				.where(eq(tickets.eventId, eventId))
				.limit(1)
				.all();
			const sold = tx
				.select({ id: products.id })
				.from(products)
				.where(
					sql`${products.eventId} = ${eventId} AND ${products.soldQuantity} > 0`,
				)
				.limit(1)
				.all();
			if (ordered.length || issued.length || sold.length) return false;
			// Products go with their group (cascade).
			tx.delete(inventoryGroups)
				.where(eq(inventoryGroups.eventId, eventId))
				.run();
			return true;
		});
	},

	async update(
		id: string,
		data: UpdateInventoryGroup,
	): Promise<InventoryGroup> {
		const parsed = updateInventoryGroupSchema.parse(data);
		const [result] = await db
			.update(inventoryGroups)
			.set(parsed as any)
			.where(eq(inventoryGroups.id, id))
			.returning();
		return result;
	},

	async validatePurchase(
		inventoryGroupId: string,
		additionalQuantity: number,
	): Promise<{ allowed: boolean; remainingCapacity: number; reason?: string }> {
		const group = (await db.query.inventoryGroups.findFirst({
			where: { id: inventoryGroupId },
			with: { products: true },
		})) as any;

		if (!group) {
			return {
				allowed: false,
				remainingCapacity: 0,
				reason: t("events.service.inventoryGroupNotFound"),
			};
		}

		// Block purchases outside the group's sales window
		const now = new Date();
		if (group.salesStartDate) {
			const start = new Date(group.salesStartDate);
			if (!isNaN(start.getTime()) && start > now) {
				return {
					allowed: false,
					remainingCapacity: 0,
					reason: t("events.service.salesOpenOn", {
						start: formatDate(start, "dateTime"),
					}),
				};
			}
		}
		if (group.salesEndDate) {
			const end = new Date(group.salesEndDate);
			if (!isNaN(end.getTime()) && end < now) {
				return {
					allowed: false,
					remainingCapacity: 0,
					reason: t("events.service.salesHaveClosed"),
				};
			}
		}

		// Sold places plus those held by unpaid checkouts (#133).
		const remaining = group.maxCapacity - groupPlacesTaken(group.products);

		return {
			allowed: remaining >= additionalQuantity,
			remainingCapacity: remaining,
			reason:
				remaining < additionalQuantity
					? t("events.service.onlySpotsRemaining", { remaining })
					: undefined,
		};
	},
};
