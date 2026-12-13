import { component$ } from "@qwik.dev/core";
import { Input, t } from "~/core/ui";

/** A group's current values, the sale dates already in the date fields' format. */
export type InventoryGroupValues = {
	id: string;
	name: string;
	maxCapacity: number;
	needsTicket: boolean;
	salesStartInput: string;
	salesEndInput: string;
};

/**
 * The fields of an inventory group, for the "New inventory group" dialog and a group's "Edit"
 * dialog (with `group`). A new group issues QR tickets unless unticked.
 */
export const InventoryGroupFields = component$<{
	group?: InventoryGroupValues;
}>(({ group }) => {
	const id = (field: string) => (group ? `${field}-${group.id}` : field);
	return (
		<>
			<Input
				id={id("group-name")}
				name="name"
				label={t("events.inventoryGroupForm.groupName")}
				value={group?.name ?? ""}
				required
			/>
			<Input
				id={id("group-capacity")}
				name="maxCapacity"
				label={t("events.inventoryGroupForm.maxCapacity")}
				type="number"
				min="1"
				value={group ? String(group.maxCapacity) : ""}
				required
			/>
			<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
				<Input
					id={id("group-sales-start")}
					name="salesStartDate"
					label={t("events.inventoryGroupForm.salesStart")}
					type="datetime-local"
					value={group?.salesStartInput ?? ""}
				/>
				<Input
					id={id("group-sales-end")}
					name="salesEndDate"
					label={t("events.inventoryGroupForm.salesEnd")}
					type="datetime-local"
					value={group?.salesEndInput ?? ""}
				/>
			</div>
			<p class="text-sm text-gray-500">
				{t("events.inventoryGroupForm.optionalLimitWhenProductsIn")}
			</p>
			<label class="flex items-center gap-2">
				<input
					type="checkbox"
					name="needsTicket"
					value="true"
					checked={group?.needsTicket ?? true}
				/>
				<span class="text-sm">
					{t("events.inventoryGroupForm.needsTicketGenerateQrCodes")}
				</span>
			</label>
		</>
	);
});
