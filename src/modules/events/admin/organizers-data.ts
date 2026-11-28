import type { RequestEventLoader } from "@qwik.dev/router";
import { usersService } from "~/core";
import { organizersService } from "../services/attendance";
import { requireAdminEvent } from "./event-guards";

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminOrganizers(event: RequestEventLoader) {
	const ctx = await requireAdminEvent(event);
	const target = ctx.event;
	// The creator and the scope's managers add and remove organisers; added organisers only see.
	const canEdit = !ctx.itemManagerOnly || ctx.user.id === target.userId;
	const query = event.url.searchParams.get("q")?.trim() ?? "";
	const [organizers, found] = await Promise.all([
		organizersService.list(target.id),
		canEdit && query.length >= 2 ? usersService.searchPublic(query, 10) : [],
	]);
	const name = (u: { name: string; familyName: string }) =>
		`${u.name} ${u.familyName}`.trim();
	return {
		event: { id: target.id, title: target.title },
		creator: { id: target.user.id, name: name(target.user) },
		organizers: organizers.map((u) => ({ id: u.id, name: name(u) })),
		canEdit,
		query,
		results: found
			.filter(
				(u) => u.id !== target.userId && !organizers.some((o) => o.id === u.id),
			)
			.map((u) => ({ id: u.id, name: name(u) })),
	};
}

export type AdminOrganizersData = Awaited<
	ReturnType<typeof loadAdminOrganizers>
>;
