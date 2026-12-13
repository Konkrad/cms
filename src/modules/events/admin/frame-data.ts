import type { RequestEventLoader } from "@qwik.dev/router";
import { itemUrl } from "~/core";
import { productsService } from "../services/products";
import { requireAdminEvent } from "./event-guards";

/**
 * Server-only: the header of every page of one event (title, date, status, its public page)
 * and which tabs it has. Loaded by the `events/[id]` layout.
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
		// The Orders tab is shown only when the event sells tickets.
		sellsTickets: (await productsService.getByEventId(e.id)).some(
			(p) => p.price > 0,
		),
	};
}

export type AdminEventFrameData = Awaited<
	ReturnType<typeof loadAdminEventFrame>
>;
