import { definePage } from "~/core";
import { loadCheckoutPage, loadPhotosPage } from "./public-checkout";
import { loadEventPage } from "./public-event";
import { loadJoinPage } from "./public-join";
import { loadTeamInvitePage } from "./public-team-invite";

export const eventDetailPage = definePage({
	id: "events.detail",
	path: "/events/:slug",
	// Open to visitors: anonymous visitors see the event, logged-in ones also their RSVP.
	// Group-only events are limited to the group's members (see `canViewEvent`).
	load: (event, { params }) => loadEventPage(event, params.slug),
	// The event venue's coordinates (the page draws the map); not a person's location.
	allowPrivateFields: [
		"latitude",
		"longitude",
		// The viewer's OWN previous answers, prefilled into the requirement steps after a
		// version bump asks again (spec 4.6).
		"foodPreference",
		"photoConsentGiven",
	],
});

export const eventCheckoutPage = definePage({
	id: "events.checkout",
	path: "/events/:slug/checkout",
	load: (event, { params }) => loadCheckoutPage(event, params.slug),
	allowPrivateFields: [
		// The logged-in buyer's OWN email, prefilled into checkout.
		"email",
		// The buyer's OWN previous answers, prefilled into the requirement steps after a version
		// bump asks again (spec 4.6).
		"foodPreference",
		"photoConsentGiven",
	],
});

export const eventPhotosPage = definePage({
	id: "events.photos",
	path: "/events/:slug/photos",
	load: (event, { params }) => loadPhotosPage(event, params.slug),
});

/**
 * A person's join link to an online meeting (`/events/join/<token>`): no login, the token is the
 * person; it leads to the meeting from 15 minutes before the start until the end.
 */
export const eventJoinPage = definePage({
	id: "events.join",
	path: "/events/join/:token",
	load: (event, { params }) => loadJoinPage(event, params.token),
});

/**
 * An emailed invitation to an event's team (`/events/team-invite/<token>`), for people
 * without an account; accepting creates it.
 */
export const eventTeamInvitePage = definePage({
	id: "events.teamInvite",
	path: "/events/team-invite/:token",
	load: (event, { params }) => loadTeamInvitePage(event, params.token),
});

// More specific paths first: the join page before an event called "join".
export const eventsPages = [
	eventJoinPage,
	eventTeamInvitePage,
	eventDetailPage,
	eventCheckoutPage,
	eventPhotosPage,
];
