import type { RequestEventLoader } from "@qwik.dev/router";
import { applicationFormChoices } from "../applications";
import { requireAdminEvent } from "./event-guards";
import { loadAdminProducts } from "./products-data";
import { signupChoiceOf } from "./signup-fields";

/**
 * Server-only: import from route loaders only, never from components.
 * An event's Sign-up tab: how people sign up (one choice: RSVP, tickets, by applying, the
 * organiser's site), the application forms it may ask, and its ticket groups and products.
 */
export async function loadAdminEventSignup(event: RequestEventLoader) {
	const { event: target } = await requireAdminEvent(event);
	const tickets = await loadAdminProducts(event);
	const hasTickets = tickets.groups.length > 0;
	// Just created with Tickets: no ticket group yet, so show Tickets (not RSVP) and its groups.
	const choice =
		!hasTickets &&
		target.signupType === "standard" &&
		event.url.searchParams.get("choice") === "tickets"
			? "tickets"
			: signupChoiceOf(target.signupType, hasTickets);
	return {
		signup: {
			signupType: target.signupType,
			externalUrl: target.externalUrl,
			applicationDeadline: target.applicationDeadline,
			applicationFormId: target.applicationFormId,
		},
		// Of the event's own scope (it may lie below the admin URL's scope).
		applicationForms: await applicationFormChoices(target.scopeId),
		// RSVP or tickets: tickets as soon as the event has a ticket group.
		choice,
		tickets,
		hasTickets,
		// Once a place is taken (sold or a team ticket) the event stays with tickets.
		anyTaken: tickets.groups.some((g) => g.taken > 0),
	};
}

export type AdminEventSignupData = Awaited<
	ReturnType<typeof loadAdminEventSignup>
>;
