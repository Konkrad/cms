import type { RequestEventCommon } from "@qwik.dev/router";
import { isWithinScope, requireModuleItemAdmin } from "~/core";
import { eventsService } from "../services/events";

/**
 * The events admin guard (a managing role on the URL's scope, or an organiser of this event)
 * plus the per-event scope check for routes under `events/[id]`: the event must exist and belong
 * to the URL's `[scope]` or a scope below it. A representative of chapter A therefore can neither
 * read nor change chapter B's events by id, and an event of A is not reachable under B's URL.
 *
 * A missing event 404s, or redirects to the events list with `onMissing: "redirect"`.
 */
export async function requireAdminEvent(
	event: RequestEventCommon,
	opts: { onMissing?: "404" | "redirect" } = {},
) {
	return requireAdminEventById(event, event.params.id, opts);
}

/** Like `requireAdminEvent` for actions that take the event id from the request body. */
export async function requireAdminEventById(
	event: RequestEventCommon,
	eventId: string,
	opts: { onMissing?: "404" | "redirect" } = {},
) {
	// Scope managers, or the event's organisers (its creator and the people added to it) for
	// this event only (`itemManagers` in the manifest).
	const ctx = await requireModuleItemAdmin(event, {
		module: "events",
		itemId: eventId,
	});
	const target = await eventsService.getById(eventId);
	if (!target) {
		if (opts.onMissing === "redirect") {
			throw event.redirect(303, `${ctx.adminBase}/events`);
		}
		throw event.error(404, "Event not found");
	}
	if (!(await isWithinScope(ctx.scope, target.scopeId))) {
		throw event.error(403, "Forbidden");
	}
	return { ...ctx, event: target };
}
