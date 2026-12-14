import type { RequestEventLoader } from "@qwik.dev/router";
import { reviews } from "~/core";
import { applicationRef, applicationsCloseAt } from "../applications";
import { groupPlacesTaken } from "../capacity";
import { applicationsService } from "../services/applications";
import { inventoryGroupsService } from "../services/inventory-groups";
import { requireAdminEvent } from "./event-guards";

/**
 * Server-only. The event's applications for its organisers and the scope's managers: who
 * applied, their answers, the state of each and whether the viewer may decide it (never their
 * own), plus how many places are left when the event has tickets.
 */
export async function loadAdminApplications(event: RequestEventLoader) {
	const { user, event: target } = await requireAdminEvent(event);
	const [rows, counts, groups] = await Promise.all([
		applicationsService.listForEvent(target.id),
		applicationsService.countByStatus(target.id),
		inventoryGroupsService.getByEventId(target.id),
	]);
	const submissions = await reviews.listFor(
		user,
		rows.map((r) => applicationRef(r.id)),
	);
	const capacity = (
		groups as unknown as Array<{
			maxCapacity: number;
			products?: Array<{ soldQuantity?: number; heldQuantity?: number }>;
		}>
	).reduce((sum, g) => sum + g.maxCapacity - groupPlacesTaken(g.products), 0);
	return {
		event: {
			id: target.id,
			title: target.title,
			takesApplications: target.signupType === "application",
			closesAt: applicationsCloseAt(target),
		},
		counts,
		// Places left on tickets (null without tickets: then accepting is the place).
		placesLeft: groups.length ? Math.max(0, capacity) : null,
		applications: rows.map((r) => {
			const submission = submissions.get(applicationRef(r.id));
			return {
				id: r.id,
				name: `${r.user.name} ${r.user.familyName}`.trim(),
				status: r.status,
				createdAt: r.createdAt,
				answers: submission?.answers ?? [],
				comment: submission?.comment ?? null,
				canDecide: submission?.canDecide ?? false,
			};
		}),
	};
}

export type AdminApplicationsData = Awaited<
	ReturnType<typeof loadAdminApplications>
>;
