import type { RequestEventLoader } from "@qwik.dev/router";
import type { TeamRole } from "../schema/event-organizers";
import { participationService } from "../services/participation";
import { teamInvitesService, teamService } from "../services/team";
import { requireAdminEvent } from "./event-guards";

const fullName = (u: { name: string; familyName: string }) =>
	`${u.name} ${u.familyName}`.trim();

export const PEOPLE_SHOW = ["all", "came", "notYet"] as const;
export type PeopleShow = (typeof PEOPLE_SHOW)[number];

/** The page's address with `show` set, the search kept. */
const showHref = (url: URL, show: PeopleShow) => {
	const params = new URLSearchParams(url.searchParams);
	if (show === "all") params.delete("show");
	else params.set("show", show);
	const qs = params.toString();
	return qs ? `${url.pathname}?${qs}` : url.pathname;
};

/**
 * Server-only: the table on an event's People tab. The team (its creator, organisers and helpers) first,
 * then everyone signed up (a ticket or a "yes"): whether they came and how, their food
 * preference and photo consent; how many said "maybe" or "no"; and, for whoever may change the
 * team, the ticket types a team ticket
 * can come from, with their places left, and the open email invitations. The list is filtered by name
 * (`?search=`) and by whether people came (`?show=came|notYet`); the counts are of everyone.
 */
export async function loadAdminPeople(event: RequestEventLoader) {
	const ctx = await requireAdminEvent(event);
	const target = ctx.event;
	// The creator and the scope's managers change the team; added organisers only see it.
	const canEditTeam = !ctx.itemManagerOnly || ctx.user.id === target.userId;
	const search = event.url.searchParams.get("search")?.trim() ?? "";
	const showParam = event.url.searchParams.get("show");
	const show: PeopleShow = PEOPLE_SHOW.includes(showParam as PeopleShow)
		? (showParam as PeopleShow)
		: "all";
	const [signedUp, summary, members, ticketTypes, invites] = await Promise.all([
		participationService.signedUpWithRequirementValues(target.id),
		participationService.getSummary(target.id),
		teamService.list(target.id),
		canEditTeam ? teamService.ticketTypes(target.id) : [],
		// The invited addresses: only for whoever may change the team.
		canEditTeam ? teamInvitesService.pendingWithEmails(target.id) : [],
	]);
	const team: { id: string; name: string; role: "creator" | TeamRole }[] = [
		{
			id: target.userId,
			name: fullName(target.user),
			role: "creator",
		},
		...members.map((m) => ({
			id: m.id,
			name: fullName(m),
			role: m.role,
		})),
	];
	const teamIds = new Set(team.map((m) => m.id));
	const byUser = new Map(
		signedUp.flatMap((p) => (p.userId ? [[p.userId, p] as const] : [])),
	);

	const row = (p: (typeof signedUp)[number]) => ({
		key: p.key,
		userId: p.userId,
		name: p.name,
		hasAccount: !!p.userId,
		signedUp: p.hasTicket ? ("ticket" as const) : ("yes" as const),
		cameVia: p.cameVia,
		foodPreference: p.foodPreference,
		photoConsentGiven: p.photoConsentGiven,
	});
	// Team members who also signed up keep their sign-up, check-in and answers.
	const teamRows = team.map((m) => {
		const p = byUser.get(m.id);
		return {
			...(p
				? row(p)
				: {
						key: `u:${m.id}`,
						userId: m.id,
						name: m.name,
						hasAccount: true,
						signedUp: null,
						cameVia: null,
						foodPreference: null,
						photoConsentGiven: null,
					}),
			name: m.name,
			role: m.role,
		};
	});
	const peopleRows = signedUp
		.filter((p) => !p.userId || !teamIds.has(p.userId))
		.map((p) => ({ ...row(p), role: null }));
	const needle = search.toLowerCase();
	const shown = (p: { name: string; cameVia: unknown }) =>
		(show === "all" || (show === "came") === Boolean(p.cameVia)) &&
		(!needle || p.name.toLowerCase().includes(needle));
	const everyone = [...teamRows, ...peopleRows];

	return {
		event: { id: target.id, title: target.title },
		scanHref: `${ctx.adminBase}/events/${target.id}/scan`,
		team: teamRows.filter(shown),
		people: peopleRows.filter(shown),
		teamCount: teamRows.length,
		signedUpCount: everyone.filter((p) => p.signedUp).length,
		cameCount: everyone.filter((p) => p.cameVia).length,
		search,
		show,
		showOptions: PEOPLE_SHOW.map((v) => ({
			value: v,
			href: showHref(event.url, v),
		})),
		maybe: summary.maybe,
		no: summary.no,
		canEditTeam,
		invites,
		ticketTypes: ticketTypes.map((t) => ({
			id: t.id,
			name: t.name,
			left: t.left,
		})),
	};
}

export type AdminPeopleData = Awaited<ReturnType<typeof loadAdminPeople>>;
