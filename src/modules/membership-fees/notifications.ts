import { createElement } from "react";
import { defineNotification, formatDate, t } from "~/core";
import NoticeEmail from "~theme/emails/Notice";

/** The membership page, where the member sees and manages their subscription. */
export const MEMBERSHIP_PATH = "/membership";

const ref = (subscriptionId: string) =>
	`membership-fees:subscription:${subscriptionId}`;

/**
 * A renewal of the membership fee could not be charged. The provider tries again; the
 * membership keeps running meanwhile. Required: it is about money the member owes.
 */
export const paymentFailedNotification = defineNotification<{
	subscriptionId: string;
}>({
	id: "membership-fees.payment-failed",
	label: t("membership-fees.notifications.paymentFailed.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => ({
		text: t("membership-fees.notifications.paymentFailed.subject"),
		href: MEMBERSHIP_PATH,
		ref: ref(data.subscriptionId),
	}),
	render: {
		email: async (_data, ctx) => ({
			subject: t("membership-fees.notifications.paymentFailed.subject"),
			react: createElement(NoticeEmail, {
				baseUrl: ctx.appUrl,
				recipientName:
					ctx.recipient.name ?? t("membership-fees.notifications.fallbackName"),
				title: t("membership-fees.notifications.paymentFailed.subject"),
				subtitle: "",
				paragraphs: [t("membership-fees.notifications.paymentFailed.body")],
				quote: null,
				buttonLabel: t("membership-fees.notifications.open"),
				buttonUrl: new URL(MEMBERSHIP_PATH, ctx.appUrl).toString(),
				unsubscribeUrl: ctx.unsubscribeUrl,
			}),
		}),
	},
});

/** The subscription ended (canceled, or the provider gave up charging). */
export const membershipEndedNotification = defineNotification<{
	subscriptionId: string;
	endedAt: string;
}>({
	id: "membership-fees.ended",
	label: t("membership-fees.notifications.ended.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => ({
		text: t("membership-fees.notifications.ended.subject"),
		href: MEMBERSHIP_PATH,
		ref: ref(data.subscriptionId),
	}),
	render: {
		email: async (data, ctx) => ({
			subject: t("membership-fees.notifications.ended.subject"),
			react: createElement(NoticeEmail, {
				baseUrl: ctx.appUrl,
				recipientName:
					ctx.recipient.name ?? t("membership-fees.notifications.fallbackName"),
				title: t("membership-fees.notifications.ended.subject"),
				subtitle: formatDate(data.endedAt),
				paragraphs: [t("membership-fees.notifications.ended.body")],
				quote: null,
				buttonLabel: t("membership-fees.notifications.open"),
				buttonUrl: new URL(MEMBERSHIP_PATH, ctx.appUrl).toString(),
				unsubscribeUrl: ctx.unsubscribeUrl,
			}),
		}),
	},
});

export const membershipFeesNotifications = [
	paymentFailedNotification,
	membershipEndedNotification,
];
