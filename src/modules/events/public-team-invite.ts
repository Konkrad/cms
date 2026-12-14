import type { RequestEventLoader } from "@qwik.dev/router";
import type { EventTeamInviteData } from "~/contracts/events";
import { getServerSession, itemUrl, usersService } from "~/core";
import { eventsService } from "./services/events";
import { teamInvitesService, teamService } from "./services/team";

/** Path of a team invitation link (site-relative; the email prefixes the site address). */
export function teamInvitePath(token: string): string {
	return `/events/team-invite/${token}`;
}

/**
 * Whether the logged-in account (if any) is the invited address. Only says match or not: the
 * page never shows the invited address.
 */
export async function inviteViewer(
	user: { id: string } | null,
	invitedEmail: string,
): Promise<"guest" | "invited" | "otherAccount"> {
	if (!user) return "guest";
	const own = (await usersService.getEmailsByIds([user.id])).get(user.id);
	return own?.toLowerCase() === invitedEmail ? "invited" : "otherAccount";
}

/**
 * An emailed team invitation (`/events/team-invite/<token>`): the event, the role and the team
 * ticket it comes with, and an Accept button. Unknown, used, withdrawn or expired links 404.
 */
export async function loadTeamInvitePage(
	requestEvent: RequestEventLoader,
	token: string,
): Promise<EventTeamInviteData> {
	requestEvent.cacheControl({ noCache: true });
	const invite = await teamInvitesService.findByTokenWithEmail(token);
	const event = invite
		? await eventsService.getById(invite.eventId)
		: undefined;
	if (!invite || !event) {
		requestEvent.status(404);
		return { state: "invalid" };
	}
	const types = invite.productId ? await teamService.ticketTypes(event.id) : [];
	return {
		state: "open",
		title: event.title,
		url: await itemUrl("events:event", event),
		startDate: event.startDate,
		role: invite.role,
		ticketType: types.find((t) => t.id === invite.productId)?.name ?? null,
		viewer: await inviteViewer(
			await getServerSession(requestEvent),
			invite.email,
		),
	};
}
