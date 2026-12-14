import type { RequestEventLoader } from "@qwik.dev/router";
import { groupPlacesTaken } from "../capacity";
import { inventoryGroupsService } from "../services/inventory-groups";
import { teamService } from "../services/team";
import { requireAdminEvent } from "./event-guards";

/**
 * A stored date as a datetime-local field's value, in the server's time zone (the same one
 * the group actions read the fields in). Empty when there is none.
 */
function dateInput(iso: string | null | undefined): string {
	if (!iso) return "";
	const d = new Date(iso);
	const two = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminProducts(event: RequestEventLoader) {
	const { event: target } = await requireAdminEvent(event);
	const [groups, types] = await Promise.all([
		inventoryGroupsService.getByEventId(target.id),
		teamService.ticketTypes(target.id),
	]);
	// Each ticket type's team tickets and places left (its own limit and its group's).
	const placesOf = new Map(types.map((t) => [t.id, t]));
	for (const group of groups as Array<{
		products?: Array<{ id: string; team?: number; left?: number }>;
	}>)
		for (const product of group.products ?? []) {
			product.team = placesOf.get(product.id)?.team ?? 0;
			product.left = placesOf.get(product.id)?.left ?? 0;
		}
	// A group's places are shared by its products: each sale (team tickets included) takes one.
	for (const group of groups as Array<{
		products?: Array<{ soldQuantity?: number; heldQuantity?: number }>;
		taken?: number;
		salesStartDate?: string | null;
		salesEndDate?: string | null;
		salesStartInput?: string;
		salesEndInput?: string;
	}>) {
		// Places held by unpaid checkouts are taken too until they are freed (#133).
		group.taken = groupPlacesTaken(group.products);
		group.salesStartInput = dateInput(group.salesStartDate);
		group.salesEndInput = dateInput(group.salesEndDate);
	}
	return {
		groups: groups as Array<{
			id: string;
			eventId: string;
			name: string;
			maxCapacity: number;
			needsTicket: boolean;
			salesStartDate?: string | null;
			salesEndDate?: string | null;
			createdAt: string;
			taken: number;
			salesStartInput: string;
			salesEndInput: string;
			products?: any[];
		}>,
		eventId: target.id,
	};
}

export type AdminProductsData = Awaited<ReturnType<typeof loadAdminProducts>>;
