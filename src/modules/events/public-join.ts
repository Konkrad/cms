import type { RequestEventLoader } from "@qwik.dev/router";
import type { EventJoinData } from "~/contracts/events";
import { itemUrl } from "~/core";
import { attendanceService, joinLinksService } from "./services/attendance";
import { eventsService } from "./services/events";

/** The personal link works from this long before the start until the event ends. */
export const JOIN_OPENS_BEFORE_MS = 15 * 60 * 1000;

/** Only web addresses are followed: never `javascript:` or other schemes from the event form. */
function meetingAddress(onlineUrl: string | null): string | null {
	if (!onlineUrl) return null;
	try {
		const url = new URL(onlineUrl);
		return url.protocol === "https:" || url.protocol === "http:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

/**
 * The personal join link (`/events/join/<token>`): no login needed, the secret token is the
 * person. From 15 minutes before the start until the end it counts the person as having taken
 * part and sends them to the meeting; otherwise it says why not.
 */
export async function loadJoinPage(
	requestEvent: RequestEventLoader,
	token: string,
	now: Date = new Date(),
): Promise<EventJoinData> {
	requestEvent.cacheControl({ noCache: true });
	const link = await joinLinksService.resolve(token);
	const event = link ? await eventsService.getById(link.eventId) : undefined;
	if (!link || !event || event.status !== "published") {
		requestEvent.status(404);
		return { state: "invalid" };
	}
	const opensAt = new Date(
		new Date(event.startDate).getTime() - JOIN_OPENS_BEFORE_MS,
	).toISOString();
	const page = {
		title: event.title,
		url: await itemUrl("events:event", event),
		opensAt,
		startDate: event.startDate,
	};
	const meeting =
		event.locationType === "in_person" ? null : meetingAddress(event.onlineUrl);
	if (!meeting) return { state: "noMeeting", ...page };
	if (!(await attendanceService.isSignedUp(event.id, link.person)))
		return { state: "notSignedUp", ...page };
	const nowIso = now.toISOString();
	if (nowIso < opensAt) return { state: "notOpen", ...page };
	if (nowIso > event.endDate) return { state: "ended", ...page };

	await attendanceService.record(event.id, link.person, "join");
	throw requestEvent.redirect(302, meeting);
}

/** An online or hybrid event with a usable meeting address. */
export function hasMeeting(event: {
	locationType: string;
	onlineUrl: string | null;
}): boolean {
	return (
		event.locationType !== "in_person" && !!meetingAddress(event.onlineUrl)
	);
}

/**
 * The viewer's own join link for an online or hybrid event, when they are signed up; null
 * otherwise (no meeting, not logged in, not signed up).
 */
export async function ownJoinUrl(
	event: { id: string; locationType: string; onlineUrl: string | null },
	userId: string | null | undefined,
): Promise<string | null> {
	if (!userId || !hasMeeting(event)) return null;
	if (!(await attendanceService.isSignedUp(event.id, { userId }))) return null;
	return joinPath(await joinLinksService.tokenFor(event.id, { userId }));
}

/** Path of a personal join link (site-relative; emails prefix the site address). */
export function joinPath(token: string): string {
	return `/events/join/${token}`;
}
