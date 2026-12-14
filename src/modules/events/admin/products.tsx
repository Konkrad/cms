import { $, component$, useSignal } from "@qwik.dev/core";
import { routeAction$, z, zod$ } from "@qwik.dev/router";
import {
	AdminTable,
	Badge,
	FormDialog,
	formatCurrency,
	formatDate,
	t,
} from "~/core/ui";
import { groupPlacesTaken } from "../capacity";
import {
	InventoryGroupFields,
	type InventoryGroupValues,
} from "../components/InventoryGroupForm";
import { ProductFields } from "../components/ProductForm";
import { inventoryGroupsService } from "../services/inventory-groups";
import { productsService } from "../services/products";
import { requireAdminEvent } from "./event-guards";
import type { AdminProductsData } from "./products-data";

/** A date from a datetime-local field (empty: no limit). */
const optionalDate = z
	.string()
	.optional()
	.transform((val) => (val ? new Date(val).toISOString() : null));

/** The fields of an inventory group, for creating and changing one. */
const groupFields = z.object({
	name: z
		.string()
		.trim()
		.min(1, t("events.admin.products.groupNameIsRequired")),
	maxCapacity: z.coerce
		.number()
		.int()
		.positive(t("events.admin.products.maxCapacityMustBeGreater")),
	// A checkbox: sent only when ticked.
	needsTicket: z
		.string()
		.optional()
		.transform((val) => val === "on" || val === "true"),
	salesStartDate: optionalDate,
	salesEndDate: optionalDate,
});

const salesWindowInOrder = (
	data: { salesStartDate: string | null; salesEndDate: string | null },
	ctx: z.RefinementCtx,
) => {
	if (
		data.salesStartDate &&
		data.salesEndDate &&
		new Date(data.salesStartDate) > new Date(data.salesEndDate)
	)
		ctx.addIssue({
			code: z.ZodIssueCode.custom,
			message: t("events.admin.products.salesStartDateMustBe"),
			path: ["salesStartDate"],
		});
};

export const useCreateInventoryGroup = routeAction$(
	async (data, event) => {
		const { event: target } = await requireAdminEvent(event);
		await inventoryGroupsService.create({
			eventId: target.id,
			name: data.name,
			maxCapacity: data.maxCapacity,
			needsTicket: data.needsTicket,
			salesStartDate: data.salesStartDate ?? undefined,
			salesEndDate: data.salesEndDate ?? undefined,
		});
		return { success: true };
	},
	zod$(groupFields.superRefine(salesWindowInOrder)),
);

/**
 * Changes a group of the event in the URL: its name, places, QR tickets and when it is on
 * sale. Never fewer places than are already taken.
 */
export const useUpdateInventoryGroup = routeAction$(
	async (data, event) => {
		const { event: target } = await requireAdminEvent(event);
		const group = await inventoryGroupsService.getById(data.groupId);
		if (!group || group.eventId !== target.id)
			return event.fail(404, {
				message: t("events.admin.products.invalidInventoryGroup"),
			});
		// Sold places and those held by unpaid checkouts (#133).
		const taken = groupPlacesTaken(
			(group as { products?: { soldQuantity: number; heldQuantity: number }[] })
				.products,
		);
		if (data.maxCapacity < taken)
			return event.fail(400, {
				message: t("events.admin.products.fewerPlacesThanTaken", { taken }),
			});
		await inventoryGroupsService.update(group.id, {
			name: data.name,
			maxCapacity: data.maxCapacity,
			needsTicket: data.needsTicket,
			salesStartDate: data.salesStartDate,
			salesEndDate: data.salesEndDate,
		});
		return { success: true };
	},
	zod$(
		groupFields
			.extend({ groupId: z.string().min(1) })
			.superRefine(salesWindowInOrder),
	),
);

export const useCreateProduct = routeAction$(
	async (data, event) => {
		await requireAdminEvent(event);
		try {
			const eventId = event.params.id;

			// Validate and transform form data
			// Note: We don't need explicit validation here since zod$ handles it
			const validatedData = data;

			// The inventory group must belong to this event: a product never crosses events.
			const inventoryGroup = await inventoryGroupsService.getById(
				validatedData.inventoryGroupId,
			);
			if (!inventoryGroup || inventoryGroup.eventId !== eventId) {
				return event.fail(400, {
					message: t("events.admin.products.invalidInventoryGroup"),
				});
			}

			// Convert features string to array
			const features = validatedData.features
				? validatedData.features
						.split(",")
						.map((f: string) => f.trim())
						.filter((f: string) => f.length > 0)
				: [];

			await productsService.create({
				eventId,
				inventoryGroupId: validatedData.inventoryGroupId,
				name: validatedData.name.trim(),
				price: validatedData.price,
				maxQuantity: validatedData.maxQuantity,
				participantCapacity: validatedData.participantCapacity,
				features,
				imageKey: validatedData.imageKey || undefined,
			});
			return { success: true };
		} catch (error) {
			console.error("Failed to create product:", error);
			return event.fail(500, {
				message: t("events.admin.products.failedToCreateProductPlease"),
			});
		}
	},
	zod$((zod) =>
		zod.object({
			inventoryGroupId: z
				.string()
				.uuid(t("events.admin.products.invalidInventoryGroup")),
			name: z.string().min(1, t("events.admin.products.productNameIsRequired")),
			price: z
				.union([z.string().transform((val) => parseFloat(val)), z.number()])
				.pipe(
					z.number().min(0, t("events.admin.products.priceCannotBeNegative")),
				),
			maxQuantity: z
				.union([
					z.string().transform((val) => parseInt(val, 10)),
					z.number().int(),
				])
				.pipe(
					z
						.number()
						.int()
						.min(0, t("events.admin.products.maxQuantityCannotBeNegative")),
				),
			participantCapacity: z
				.union([
					z.string().transform((val) => parseInt(val, 10)),
					z.number().int(),
				])
				.pipe(
					z
						.number()
						.int()
						.min(1, t("events.admin.products.participantCapacityMustBeAt")),
				)
				.default(1),
			features: z.string().default(""),
			imageKey: z.string().optional().or(z.literal("")),
		}),
	),
);

type Props = { data: AdminProductsData };

/** "Add product" for one inventory group: the dialog posts that group's id. */
/** "Edit" on a group: its name, places, QR tickets and when it is on sale, in a dialog. */
const EditGroup = component$<{ group: InventoryGroupValues }>(({ group }) => {
	const update = useUpdateInventoryGroup();
	return (
		<FormDialog
			label={t("events.admin.products.editGroup")}
			title={t("events.admin.products.editGroupTitle", { name: group.name })}
			submitLabel={t("events.admin.products.saveGroup")}
			action={update}
			variant="secondary"
			testId="edit-inventory-group"
		>
			<input type="hidden" name="groupId" value={group.id} />
			<InventoryGroupFields group={group} />
		</FormDialog>
	);
});

const AddProduct = component$<{ groupId: string; groupName: string }>(
	({ groupId, groupName }) => {
		const createProduct = useCreateProduct();
		// The image is uploaded when the form is sent (the uploader waits for this signal).
		const uploadTrigger = useSignal(false);
		return (
			<FormDialog
				label={t("events.admin.products.addProduct")}
				title={`${t("events.productForm.newProduct")} · ${groupName}`}
				submitLabel={t("events.productForm.createProduct")}
				action={createProduct}
				variant="secondary"
				onSubmit$={$(() => {
					uploadTrigger.value = true;
				})}
				testId="add-product"
			>
				<input type="hidden" name="inventoryGroupId" value={groupId} />
				<ProductFields uploadTrigger={uploadTrigger} />
			</FormDialog>
		);
	},
);

/** A group's places: how many are taken, as a number and a bar. */
const PlacesTaken = component$<{ taken: number; capacity: number }>(
	({ taken, capacity }) => {
		const share = capacity > 0 ? Math.min(100, (taken / capacity) * 100) : 0;
		return (
			<div class="w-48" data-testid="group-places">
				<div class="text-sm text-gray-700">
					{t("events.admin.products.placesTaken", { taken, capacity })}
				</div>
				<div class="mt-1 h-1.5 rounded-full bg-gray-200">
					<div
						class={`h-1.5 rounded-full ${share >= 100 ? "bg-amber-500" : "bg-blue-600"}`}
						style={{ width: `${share}%` }}
					/>
				</div>
			</div>
		);
	},
);

/**
 * An event's Tickets tab, in two levels: each inventory group is a section (its places, whether
 * it issues QR tickets, its sales window, "Add product"), and the products sold from its places
 * are the rows of its table. Groups and products are added in dialogs.
 */
export const AdminEventProducts = component$<Props>(({ data }) => {
	const createGroup = useCreateInventoryGroup();

	return (
		<div class="space-y-6">
			<div class="flex items-start justify-between gap-4">
				<div>
					<h2 class="text-lg font-semibold text-gray-900">
						{t("events.admin.products.inventoryGroupsProducts")}
					</h2>
					<p class="mt-1 text-sm text-gray-500">
						{t("events.admin.products.intro")}
					</p>
				</div>
				<FormDialog
					label={t("events.admin.products.newInventoryGroup")}
					submitLabel={t("events.inventoryGroupForm.createGroup")}
					action={createGroup}
					testId="new-inventory-group"
				>
					<InventoryGroupFields />
				</FormDialog>
			</div>

			{data.groups.length === 0 && (
				<div class="rounded-lg bg-white p-8 text-center text-sm text-gray-500 shadow-sm">
					<p class="mb-2">{t("events.admin.products.noInventoryGroupsYet")}</p>
					<p>{t("events.admin.products.createAnInventoryGroupTo")}</p>
				</div>
			)}

			{data.groups.map((group) => (
				<section
					key={group.id}
					class="space-y-2"
					data-testid="inventory-group"
					aria-label={group.name}
				>
					<div class="flex flex-wrap items-end justify-between gap-4">
						<div>
							<div class="flex items-center gap-2">
								<h3 class="text-base font-semibold text-gray-900">
									{group.name}
								</h3>
								<Badge variant={group.needsTicket ? "info" : "default"}>
									{group.needsTicket
										? t("events.admin.products.qrTickets")
										: t("events.admin.products.noTickets")}
								</Badge>
							</div>
							<p class="mt-0.5 text-sm text-gray-500">
								{group.salesStartDate || group.salesEndDate
									? t("events.admin.products.salesWindow", {
											from: group.salesStartDate
												? formatDate(group.salesStartDate, "dateTime")
												: "—",
											until: group.salesEndDate
												? formatDate(group.salesEndDate, "dateTime")
												: "—",
										})
									: t("events.admin.products.salesAnyTime")}
							</p>
						</div>
						<div class="flex items-end gap-4">
							<PlacesTaken taken={group.taken} capacity={group.maxCapacity} />
							<EditGroup
								group={{
									id: group.id,
									name: group.name,
									maxCapacity: group.maxCapacity,
									needsTicket: group.needsTicket,
									salesStartInput: group.salesStartInput,
									salesEndInput: group.salesEndInput,
								}}
							/>
							<AddProduct groupId={group.id} groupName={group.name} />
						</div>
					</div>

					<AdminTable
						columns={[
							{ label: t("events.admin.products.product") },
							{ label: t("events.admin.products.price") },
							{ label: t("events.admin.products.soldColumn") },
							{ label: t("events.admin.products.teamColumn") },
							{ label: t("events.admin.products.leftColumn") },
						]}
						empty={
							group.products && group.products.length > 0
								? null
								: t("events.admin.products.noProductsYetAddOne")
						}
					>
						<tbody>
							{(group.products ?? []).map((product) => (
								<tr key={product.id} data-testid="product-row">
									<td>
										<div class="flex items-center gap-3">
											{product.imageUrl && (
												<img
													width={40}
													height={40}
													src={product.imageUrl}
													alt=""
													class="h-10 w-10 shrink-0 rounded-sm object-cover"
												/>
											)}
											<div>
												<div class="font-medium text-gray-900">
													{product.name}
												</div>
												{product.features && product.features.length > 0 && (
													<div class="text-xs text-gray-500">
														{product.features.join(", ")}
													</div>
												)}
											</div>
										</div>
									</td>
									<td class="whitespace-nowrap">
										{formatCurrency(product.price, "EUR")}
									</td>
									<td class="whitespace-nowrap">
										{product.maxQuantity
											? `${product.soldQuantity} / ${product.maxQuantity}`
											: product.soldQuantity}
									</td>
									<td>{product.team}</td>
									<td data-testid="ticket-type-places">{product.left}</td>
								</tr>
							))}
						</tbody>
					</AdminTable>
				</section>
			))}
		</div>
	);
});
