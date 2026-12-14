import { createElement } from "react";
import {
	adminUrl,
	defineNotification,
	formatCurrency,
	formatDate,
	getScope,
	itemUrl,
	t,
} from "~/core";
import NoticeEmail from "~theme/emails/Notice";
import TicketConfirmationEmail from "~theme/emails/TicketConfirmation";
import { hasMeeting, joinPath } from "./public-join";
import { teamInvitePath } from "./public-team-invite";
import type { TeamRole } from "./schema/event-organizers";
import { attendanceService, joinLinksService } from "./services/attendance";
import { eventsService } from "./services/events";
import { icalService } from "./services/ical";
import { TEAM_INVITE_DAYS } from "./services/team";
import { ticketsService } from "./services/tickets";

/**
 * Notifications of the events module (declared in the manifest, sent with `notify(id, ...)`).
 * Renderers run in the outbox worker; they load the event and tickets by the ids in `data`.
 */

export interface TicketConfirmationData extends Record<string, unknown> {
	eventId: string;
	/** Shown as the order reference (the ticket id for a free RSVP without transaction). */
	transactionId: string;
	products: { name: string; quantity: number; amount: number }[];
	totalAmount: number;
	ticketIds: string[];
}

/** Ticket confirmation to the buyer (paid purchase or free RSVP). Required. */
export const ticketConfirmationNotification =
	defineNotification<TicketConfirmationData>({
		id: "events.ticket-confirmation",
		label: t("events.notifications.ticketConfirmation.label"),
		channels: ["email"],
		optional: false,
		// Leads to the buyer's tickets.
		site: async (data) => {
			const event = await eventsService.getById(data.eventId);
			return event
				? {
						text: t("events.notifications.ticketConfirmation.subject", {
							title: event.title,
						}),
						href: "/profile/tickets",
						ref: `events:event:${event.id}`,
					}
				: null;
		},
		render: {
			async email(data, ctx) {
				const event = await eventsService.getById(data.eventId);
				if (!event) throw new Error(`Event ${data.eventId} not found`);
				// Read at send time: the QR links show the ticket's current uuid.
				const tickets = await ticketsService.getQrCodeRefsByIds(data.ticketIds);
				// Online and hybrid events: one personal join link per person on the tickets.
				const joinLinks = hasMeeting(event)
					? await Promise.all(
							(await attendanceService.peopleOnTickets(data.ticketIds)).map(
								async ({ person, name }) => ({
									name,
									url: new URL(
										joinPath(await joinLinksService.tokenFor(event.id, person)),
										ctx.appUrl,
									).toString(),
								}),
							),
						)
					: [];
				return {
					subject: t("events.notifications.ticketConfirmation.subject", {
						title: event.title,
					}),
					react: createElement(TicketConfirmationEmail, {
						baseUrl: ctx.appUrl,
						event: {
							title: event.title,
							date: formatDate(event.startDate, "dateTime"),
							// Never the meeting address: online, everyone has their own link below.
							location:
								event.address ||
								(hasMeeting(event)
									? t("events.notifications.ticketConfirmation.online")
									: undefined),
						},
						transaction: {
							buyerName: ctx.recipient.name || ctx.recipient.address,
							transactionId: data.transactionId,
							products: data.products,
							totalAmount: data.totalAmount,
						},
						hasTickets: tickets.length > 0,
						tickets,
						joinLinks,
					}),
					// Built at send time from the event id, so the outbox stores no binary data.
					attachments: [
						{
							filename: "event.ics",
							content: icalService.generateEventIcs(
								event,
								new URL(
									await itemUrl("events:event", event),
									ctx.appUrl,
								).toString(),
							),
							contentType: "text/calendar; charset=utf-8; method=PUBLISH",
						},
					],
				};
			},
		},
	});

export interface TicketsRefusedData extends Record<string, unknown> {
	eventId: string;
	/** The order whose payment is refunded. */
	transactionId: string;
}

/**
 * To the buyer: a payment arrived after their checkout had expired and the places are gone
 * meanwhile, so no tickets are issued and the payment is refunded in full (#133). Required.
 */
export const ticketsRefusedNotification =
	defineNotification<TicketsRefusedData>({
		id: "events.tickets-refused",
		label: t("events.notifications.ticketsRefused.label"),
		channels: ["email"],
		optional: false,
		site: async (data) => {
			const event = await eventsService.getById(data.eventId);
			return event
				? {
						text: t("events.notifications.ticketsRefused.subject", {
							title: event.title,
						}),
						href: await itemUrl("events:event", event),
						ref: `events:event:${event.id}`,
					}
				: null;
		},
		render: {
			async email(data, ctx) {
				const event = await eventsService.getById(data.eventId);
				if (!event) throw new Error(`Event ${data.eventId} not found`);
				return {
					subject: t("events.notifications.ticketsRefused.subject", {
						title: event.title,
					}),
					react: createElement(NoticeEmail, {
						baseUrl: ctx.appUrl,
						recipientName:
							ctx.recipient.name ?? t("events.notifications.fallbackName"),
						title: t("events.notifications.ticketsRefused.title"),
						subtitle: event.title,
						paragraphs: [
							t("events.notifications.ticketsRefused.body", {
								title: event.title,
								date: formatDate(event.startDate),
							}),
							t("events.notifications.ticketsRefused.refund", {
								order: data.transactionId,
							}),
						],
						quote: null,
						buttonLabel: t("events.notifications.ticketsRefused.button"),
						buttonUrl: new URL(
							await itemUrl("events:event", event),
							ctx.appUrl,
						).toString(),
						unsubscribeUrl: ctx.unsubscribeUrl,
					}),
				};
			},
		},
	});

export interface SaleAlertData extends Record<string, unknown> {
	productName: string;
	quantity: number;
	/** Line total in euros. */
	amount: number;
	remaining: number;
}

/** "New sale" alert to the ops Telegram channel, one per purchased product. Required. */
export const saleAlertNotification = defineNotification<SaleAlertData>({
	id: "events.sale",
	label: t("events.notifications.sale.label"),
	channels: ["telegram"],
	optional: false,
	render: {
		telegram: (data) =>
			`${t("events.notifications.sale.line", {
				quantity: data.quantity,
				product: data.productName,
				amount: formatCurrency(data.amount, "EUR"),
			})}\n${t("events.notifications.sale.remaining", { count: data.remaining })}`,
	},
});

/** Where an organiser fills in, and reviewers read, an event's debrief: its admin Review tab. */
async function eventReviewTab(event: { id: string; scopeId: string }) {
	const scope = await getScope(event.scopeId);
	return scope ? adminUrl(scope.path, `events/${event.id}/overview`) : "/admin";
}

/** Asks the organiser of an event that ended for its debrief (once, plus one reminder). */
export const debriefRequestedNotification = defineNotification<{
	eventId: string;
	reminder: boolean;
}>({
	id: "events.debrief-requested",
	label: t("events.notifications.debriefRequested.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => {
		const event = await eventsService.getById(data.eventId);
		if (!event) return null;
		return {
			text: data.reminder
				? t("events.notifications.debriefRequested.reminderSubject", {
						title: event.title,
					})
				: t("events.notifications.debriefRequested.subject", {
						title: event.title,
					}),
			href: `${await eventReviewTab(event)}#event-debrief`,
			ref: `events:event:${event.id}`,
		};
	},
	render: {
		async email(data, ctx) {
			const event = await eventsService.getById(data.eventId);
			if (!event) throw new Error(`Event ${data.eventId} not found`);
			return {
				subject: data.reminder
					? t("events.notifications.debriefRequested.reminderSubject", {
							title: event.title,
						})
					: t("events.notifications.debriefRequested.subject", {
							title: event.title,
						}),
				react: createElement(NoticeEmail, {
					baseUrl: ctx.appUrl,
					recipientName:
						ctx.recipient.name ?? t("events.notifications.fallbackName"),
					title: data.reminder
						? t("events.notifications.debriefRequested.reminderTitle")
						: t("events.notifications.debriefRequested.title"),
					subtitle: event.title,
					paragraphs: [
						data.reminder
							? t("events.notifications.debriefRequested.reminderBody", {
									title: event.title,
								})
							: t("events.notifications.debriefRequested.body", {
									title: event.title,
								}),
					],
					quote: null,
					buttonLabel: t("events.notifications.debriefRequested.button"),
					buttonUrl: new URL(
						await eventReviewTab(event),
						ctx.appUrl,
					).toString(),
					unsubscribeUrl: ctx.unsubscribeUrl,
				}),
			};
		},
	},
});

/** Tells the event's reviewing coordinator that its debrief was filled in. */
export const debriefSubmittedNotification = defineNotification<{
	eventId: string;
}>({
	id: "events.debrief-submitted",
	label: t("events.notifications.debriefSubmitted.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => {
		const event = await eventsService.getById(data.eventId);
		return event
			? {
					text: t("events.notifications.debriefSubmitted.site", {
						title: event.title,
					}),
					href: `${await eventReviewTab(event)}#event-debrief`,
					ref: `events:event:${event.id}`,
				}
			: null;
	},
	render: {
		async email(data, ctx) {
			const event = await eventsService.getById(data.eventId);
			if (!event) throw new Error(`Event ${data.eventId} not found`);
			return {
				subject: t("events.notifications.debriefSubmitted.subject", {
					title: event.title,
				}),
				react: createElement(NoticeEmail, {
					baseUrl: ctx.appUrl,
					recipientName:
						ctx.recipient.name ?? t("events.notifications.fallbackName"),
					title: t("events.notifications.debriefSubmitted.title"),
					subtitle: event.title,
					paragraphs: [
						t("events.notifications.debriefSubmitted.body", {
							title: event.title,
						}),
					],
					quote: null,
					buttonLabel: t("events.notifications.debriefSubmitted.button"),
					buttonUrl: new URL(
						await eventReviewTab(event),
						ctx.appUrl,
					).toString(),
					unsubscribeUrl: ctx.unsubscribeUrl,
				}),
			};
		},
	},
});

/** To the waitlist: ticket sales of an event have opened (#144, `waitlist.ts`). */
export const salesOpenNotification = defineNotification<{ eventId: string }>({
	id: "events.sales-open",
	label: t("events.notifications.salesOpen.label"),
	channels: ["email"],
	optional: true,
	site: async (data) => {
		const event = await eventsService.getById(data.eventId);
		return event
			? {
					text: t("events.notifications.salesOpen.subject", {
						title: event.title,
					}),
					href: await itemUrl("events:event", event),
					ref: `events:event:${event.id}`,
				}
			: null;
	},
	render: {
		async email(data, ctx) {
			const event = await eventsService.getById(data.eventId);
			if (!event) throw new Error(`Event ${data.eventId} not found`);
			return {
				subject: t("events.notifications.salesOpen.subject", {
					title: event.title,
				}),
				react: createElement(NoticeEmail, {
					baseUrl: ctx.appUrl,
					recipientName:
						ctx.recipient.name ?? t("events.notifications.fallbackName"),
					title: t("events.notifications.salesOpen.title"),
					subtitle: event.title,
					paragraphs: [
						t("events.notifications.salesOpen.body", {
							title: event.title,
							date: formatDate(event.startDate),
						}),
					],
					quote: null,
					buttonLabel: t("events.notifications.salesOpen.button"),
					buttonUrl: new URL(
						await itemUrl("events:event", event),
						ctx.appUrl,
					).toString(),
					unsubscribeUrl: ctx.unsubscribeUrl,
				}),
			};
		},
	},
});

const TEAM_ROLE_LABEL: Record<TeamRole, () => string> = {
	organiser: () => t("events.admin.people.organiser"),
	volunteer: () => t("events.admin.people.volunteer"),
	speaker: () => t("events.admin.people.speaker"),
	crew: () => t("events.admin.people.crew"),
};

/**
 * A team invitation by email for someone without an account (no `site` line: there is no
 * account to show it to). The link's token travels in `data`; the invitation keeps only its
 * hash, and the link stops working once accepted, replaced or withdrawn.
 */
export const teamInviteNotification = defineNotification<{
	eventId: string;
	token: string;
	role: TeamRole;
	inviterName: string;
}>({
	id: "events.team-invite",
	label: t("events.notifications.teamInvite.label"),
	channels: ["email"],
	optional: false,
	render: {
		async email(data, ctx) {
			const event = await eventsService.getById(data.eventId);
			if (!event) throw new Error(`Event ${data.eventId} not found`);
			return {
				subject: t("events.notifications.teamInvite.subject", {
					title: event.title,
				}),
				react: createElement(NoticeEmail, {
					baseUrl: ctx.appUrl,
					recipientName: t("events.notifications.fallbackName"),
					title: t("events.notifications.teamInvite.title"),
					subtitle: `${event.title} · ${formatDate(event.startDate, "dateLong")}`,
					paragraphs: [
						t("events.notifications.teamInvite.body", {
							name: data.inviterName,
							title: event.title,
							role: TEAM_ROLE_LABEL[data.role](),
						}),
						t("events.notifications.teamInvite.expiry", {
							days: TEAM_INVITE_DAYS,
						}),
					],
					quote: null,
					buttonLabel: t("events.notifications.teamInvite.button"),
					buttonUrl: new URL(teamInvitePath(data.token), ctx.appUrl).toString(),
					unsubscribeUrl: null,
				}),
			};
		},
	},
});
