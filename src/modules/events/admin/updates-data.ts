import type { RequestEventLoader } from "@qwik.dev/router";
import {
	adminUpdatesFor,
	allowedVisibilities,
	itemUrl,
	type Visibility,
} from "~/core";
import { requireAdminEvent } from "./event-guards";

/**
 * Server-only: import from route loaders only, never from components.
 * The notes and articles about an event (any visibility: the viewer manages the event's scope)
 * and where to write a new one.
 */
export async function loadAdminEventUpdates(event: RequestEventLoader) {
	const { event: target, adminBase } = await requireAdminEvent(event, {
		onMissing: "redirect",
	});
	return {
		event: {
			id: target.id,
			title: target.title,
			url: await itemUrl("events:event", target),
		},
		newHref: `${adminBase}/events/${target.id}/updates/new`,
		updates: await adminUpdatesFor("events:event", target.id),
	};
}

/** The visibilities the organiser may publish with, the event's own first. */
async function visibilitiesFor(
	user: Parameters<typeof allowedVisibilities>[0],
	target: { scopeId: string; visibility: Visibility },
) {
	const allowed = await allowedVisibilities(user, target.scopeId);
	return allowed.includes(target.visibility)
		? [target.visibility, ...allowed.filter((v) => v !== target.visibility)]
		: allowed;
}

/** Server-only: the "Write note" / "Write article" page (`?type=note|article`). */
export async function loadAdminEventUpdateNew(event: RequestEventLoader) {
	const {
		user,
		event: target,
		adminBase,
	} = await requireAdminEvent(event, {
		onMissing: "redirect",
	});
	return {
		type:
			event.url.searchParams.get("type") === "article"
				? ("article" as const)
				: ("note" as const),
		visibilities: await visibilitiesFor(user, target),
		updatesHref: `${adminBase}/events/${target.id}/updates`,
	};
}

export type AdminEventUpdatesData = Awaited<
	ReturnType<typeof loadAdminEventUpdates>
>;

export type AdminEventUpdateNewData = Awaited<
	ReturnType<typeof loadAdminEventUpdateNew>
>;
