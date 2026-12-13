import type { RequestEventCommon } from "@qwik.dev/router";
import { isWithinScope, requireModuleItemAdmin } from "~/core";
import { organizersService } from "../services/attendance";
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

/**
 * Like `requireAdminEvent`, for what only the event's organisers do (its creator and the people
 * added as organisers): submitting the event and its debrief. Managers of the scope who are not
 * organisers may open the event but get 403 here.
 */
export async function requireEventOrganiser(event: RequestEventCommon) {
	const ctx = await requireAdminEvent(event);
	if (!(await organizersService.isOrganizer(ctx.event.id, ctx.user.id)))
		throw event.error(403, "Only the event's organisers can do this");
	return ctx;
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
