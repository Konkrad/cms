import type { RequestEventLoader } from "@qwik.dev/router";
import { allowedVisibilities, requireModuleAdmin } from "~/core";
import { applicationFormChoices } from "../applications";
import { requireAdminEvent } from "./event-guards";

/** Server-only: import from route loaders only, never from components. */
export async function loadNewEventContext(event: RequestEventLoader) {
	const ctx = await requireModuleAdmin(event, { module: "events" });
	return {
		isRoot: ctx.isRoot,
		adminBase: ctx.adminBase,
		// Visibilities the user may pick in this scope (public needs coordinator or above).
		visibilities: await allowedVisibilities(ctx.user, ctx.scope.id),
		// The application forms an event of this scope may ask.
		applicationForms: await applicationFormChoices(ctx.scope.id),
	};
}

/**
 * The same context for editing an existing event: its managers or its organisers (who may
 * have no role on the scope).
 */
export async function loadEditEventContext(event: RequestEventLoader) {
	const ctx = await requireAdminEvent(event);
	return {
		isRoot: ctx.isRoot,
		adminBase: ctx.adminBase,
		visibilities: await allowedVisibilities(ctx.user, ctx.scope.id),
		// Of the event's own scope (it may lie below the admin URL's scope).
		applicationForms: await applicationFormChoices(ctx.event.scopeId),
	};
}

export type NewEventContext = Awaited<ReturnType<typeof loadNewEventContext>>;
