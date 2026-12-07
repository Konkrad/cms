import type { RequestEventLoader } from "@qwik.dev/router";
import { itemUrl } from "~/core";
import { requireAdminEvent } from "./event-guards";

/**
 * Server-only: the header of every page of one event (title, date, status, its public page)
 * and what the viewer may open there. Loaded by the `events/[id]` layout.
 */
export async function loadAdminEventFrame(event: RequestEventLoader) {
	const ctx = await requireAdminEvent(event);
	const e = ctx.event;
	return {
		event: {
			id: e.id,
			title: e.title,
			startDate: e.startDate,
			status: e.status,
		},
		publicUrl:
			e.status === "published" ? await itemUrl("events:event", e) : null,
		base: `${ctx.adminBase}/events/${e.id}`,
		// Free tickets create accounts, so they stay with the organisation's admins.
		canCompTickets: ctx.isRoot && !ctx.itemManagerOnly,
	};
}

export type AdminEventFrameData = Awaited<
	ReturnType<typeof loadAdminEventFrame>
>;
