import { createElement } from "react";
import { adminUrl, defineNotification, getScope, itemUrl, t } from "~/core";
import NoticeEmail from "~theme/emails/Notice";
import { applicationsService } from "./services/applications";
import { eventsService } from "./services/events";

/**
 * Emails of event applications (the review type sends its own: `ownEmails`). Required: an
 * organiser must hear about a new application, an applicant about the decision.
 */

/** The context for an in-site update: null once the application or its event is gone. */
async function siteContext(applicationId: string) {
	const application = await applicationsService.getById(applicationId);
	if (!application || !(await eventsService.getById(application.eventId)))
		return null;
	return applicationContext(applicationId);
}

async function applicationContext(applicationId: string) {
	const application = await applicationsService.getById(applicationId);
	if (!application) throw new Error(`Application ${applicationId} not found`);
	const event = await eventsService.getById(application.eventId);
	if (!event) throw new Error(`Event ${application.eventId} not found`);
	const scope = await getScope(event.scopeId);
	return {
		application,
		event,
		tabUrl: scope
			? adminUrl(scope.path, `events/${event.id}/people`)
			: "/admin",
		eventUrl: await itemUrl("events:event", event),
	};
}

/** Tells the event's organisers about a new application. */
export const applicationReceivedNotification = defineNotification<{
	applicationId: string;
}>({
	id: "events.application-received",
	label: t("events.notifications.applicationReceived.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => {
		const c = await siteContext(data.applicationId);
		return c
			? {
					text: t("events.notifications.applicationReceived.subject", {
						title: c.event.title,
					}),
					href: c.tabUrl,
					ref: `events:event:${c.event.id}`,
				}
			: null;
	},
	render: {
		async email(data, ctx) {
			const c = await applicationContext(data.applicationId);
			return {
				subject: t("events.notifications.applicationReceived.subject", {
					title: c.event.title,
				}),
				react: createElement(NoticeEmail, {
					baseUrl: ctx.appUrl,
					recipientName:
						ctx.recipient.name ?? t("events.notifications.fallbackName"),
					title: t("events.notifications.applicationReceived.title"),
					subtitle: c.event.title,
					paragraphs: [
						t("events.notifications.applicationReceived.body", {
							title: c.event.title,
						}),
					],
					quote: null,
					buttonLabel: t("events.notifications.applicationReceived.button"),
					buttonUrl: new URL(c.tabUrl, ctx.appUrl).toString(),
					unsubscribeUrl: ctx.unsubscribeUrl,
				}),
			};
		},
	},
});

/** Tells the applicant whether they were accepted (with the organisers' comment, if any). */
export const applicationDecidedNotification = defineNotification<{
	applicationId: string;
	accepted: boolean;
	comment: string | null;
}>({
	id: "events.application-decided",
	label: t("events.notifications.applicationDecided.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => {
		const c = await siteContext(data.applicationId);
		if (!c) return null;
		const title = c.event.title;
		return {
			text: data.accepted
				? t("events.notifications.applicationDecided.acceptedSubject", {
						title,
					})
				: t("events.notifications.applicationDecided.rejectedSite", { title }),
			href: c.eventUrl,
			ref: `events:event:${c.event.id}`,
		};
	},
	render: {
		async email(data, ctx) {
			const c = await applicationContext(data.applicationId);
			const title = c.event.title;
			return {
				subject: data.accepted
					? t("events.notifications.applicationDecided.acceptedSubject", {
							title,
						})
					: t("events.notifications.applicationDecided.rejectedSubject", {
							title,
						}),
				react: createElement(NoticeEmail, {
					baseUrl: ctx.appUrl,
					recipientName:
						ctx.recipient.name ?? t("events.notifications.fallbackName"),
					title: data.accepted
						? t("events.notifications.applicationDecided.acceptedTitle")
						: t("events.notifications.applicationDecided.rejectedTitle"),
					subtitle: c.event.title,
					paragraphs: [
						data.accepted
							? t("events.notifications.applicationDecided.acceptedBody", {
									title,
								})
							: t("events.notifications.applicationDecided.rejectedBody", {
									title,
								}),
					],
					quote: data.comment,
					buttonLabel: t("events.notifications.applicationDecided.button"),
					buttonUrl: new URL(c.eventUrl, ctx.appUrl).toString(),
					unsubscribeUrl: ctx.unsubscribeUrl,
				}),
			};
		},
	},
});
