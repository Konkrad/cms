import type { MyThing } from "~/contracts/notifications";
import { adminUrl, getScope, t, withItemUrls } from "~/core";
import { applicationsService } from "./services/applications";
import { eventsService } from "./services/events";
import { participationService } from "./services/participation";
import { ticketsService } from "./services/tickets";

type Card = Omit<MyThing, "action" | "update">;

/**
 * "My things" of the events module (manifest `userThings`): one card per event the user
 * organises, said yes to, holds tickets for or applied to. Server-only.
 */
export async function eventThings(user: { id: string }): Promise<Card[]> {
	const [organisedIds, going, tickets, applications] = await Promise.all([
		eventsService.listOrganisedIds(user.id),
		participationService.getByUserId(user.id),
		ticketsService.getByBuyerId(user.id),
		applicationsService.listByUser(user.id),
	]);
	const organised = new Set(organisedIds);
	const goingIds = new Set([...going.upcoming, ...going.past].map((e) => e.id));
	const ticketCount = new Map<string, number>();
	for (const ticket of tickets)
		ticketCount.set(ticket.eventId, (ticketCount.get(ticket.eventId) ?? 0) + 1);
	const applicationOf = new Map(applications.map((a) => [a.eventId, a.status]));
	const ids = new Set([
		...organised,
		...goingIds,
		...ticketCount.keys(),
		...applicationOf.keys(),
	]);
	const rows = await withItemUrls(
		"events:event",
		await eventsService.listCardsByIds([...ids]),
	);
	const now = new Date().toISOString();

	return Promise.all(
		rows.map(async (e): Promise<Card> => {
			const over = e.endDate < now;
			const facts: string[] = [];
			const tickets = ticketCount.get(e.id) ?? 0;
			const application = applicationOf.get(e.id);
			const card: Card = {
				ref: `events:event:${e.id}`,
				kind: t("events.things.event"),
				title: e.title,
				href: e.url,
				date: e.startDate,
				when: over ? "past" : "current",
				status: over ? t("events.things.ended") : null,
				tone: "neutral",
				facts,
			};
			if (organised.has(e.id)) {
				facts.push(t("events.things.youOrganise"));
				const scope = await getScope(e.scopeId);
				if (scope) card.href = adminUrl(scope.path, `events/${e.id}/overview`);
				if (e.status === "draft") {
					card.status = t("events.things.draft");
					card.when = "current";
				} else if (e.status === "in_review") {
					card.status = t("events.things.waitingForApproval");
					card.tone = "waiting";
					card.when = "current";
				} else {
					card.extraLink = {
						label: t("events.things.viewOnSite"),
						href: e.url,
					};
					if (!over) {
						card.status = t("events.things.published");
						card.tone = "good";
					}
				}
			}
			if (application === "in_review") {
				card.status = t("events.things.applicationInReview");
				card.tone = "waiting";
			} else if (application === "accepted" && !over) {
				card.status = t("events.things.accepted");
				card.tone = "good";
			} else if (application === "rejected") {
				card.status = t("events.things.notAccepted");
				card.tone = "bad";
			}
			if (goingIds.has(e.id))
				facts.push(
					over ? t("events.things.youWent") : t("events.things.youAreGoing"),
				);
			if (tickets > 0) {
				facts.push(t("events.things.tickets", { count: tickets }));
				if (!organised.has(e.id))
					card.extraLink = {
						label: t("events.things.showTickets"),
						href: "/profile/tickets",
					};
			}
			return card;
		}),
	);
}
