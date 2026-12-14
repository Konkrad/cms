import { createElement } from "react";
import { formatDate, formatMoney, t } from "~/core/i18n";
import { defineNotification } from "~/core/notifications/define";
import { notify } from "~/core/notifications/notify";
import type { PaymentInfo } from "~/core/payments/payments";
import { paymentsService } from "~/core/payments/payments.service";
import PaymentReceiptEmail from "~theme/emails/PaymentReceipt";

/**
 * The generic receipt core sends when a payment or a renewal is paid (spec 4.7). Modules send
 * their own domain mail (tickets with QR codes) besides it. Required: a receipt cannot be muted.
 */

export const paymentReceiptNotification = defineNotification<{
	paymentId: string;
	renewal: boolean;
}>({
	id: "payments.receipt",
	label: t("core.payments.receipt.label"),
	channels: ["email"],
	optional: false,
	// Leads to what was paid for (the event of a ticket), else the profile.
	site: async (data) => {
		const payment = await paymentsService.getById(data.paymentId);
		if (!payment) return null;
		// Lazy: the refs registry imports every module manifest.
		const { resolveRef } = await import("~/core/registry/refs");
		const href = payment.subjectRef
			? await resolveRef(payment.subjectRef)
			: null;
		return {
			text: t("core.payments.receipt.subject", {
				total: formatMoney(payment.amount, payment.currency),
			}),
			href: href ?? "/profile",
			ref: payment.subjectRef ?? undefined,
		};
	},
	render: {
		email: async (data, ctx) => {
			const payment = await paymentsService.getById(data.paymentId);
			if (!payment) throw new Error(`Payment ${data.paymentId} not found`);
			const total = formatMoney(payment.amount, payment.currency);
			return {
				subject: t("core.payments.receipt.subject", { total }),
				react: createElement(PaymentReceiptEmail, {
					baseUrl: ctx.appUrl,
					recipientName: ctx.recipient.name ?? t("core.email.fallbackName"),
					date: formatDate(payment.paidAt ?? payment.updatedAt),
					reference: payment.id,
					lines: payment.lines.map((line) => ({
						label: line.label,
						quantity: line.quantity,
						amount: formatMoney(line.amount * line.quantity, payment.currency),
					})),
					total,
					note: data.renewal ? t("core.payments.receipt.renewed") : null,
				}),
			};
		},
	},
});

/** Core's receipt handler (queued with the module's `onPaid` / `onRenewed`). */
export async function sendReceipt(payment: PaymentInfo): Promise<void> {
	await notify(paymentReceiptNotification.id, {
		to: payment.userId,
		data: { paymentId: payment.id, renewal: payment.change === "renewed" },
	});
}

/**
 * The notice core sends the buyer for every refund, full or partial (#124): the amount that goes
 * back and what is left paid. Required, like the receipt.
 */
export const paymentRefundNotification = defineNotification<{
	paymentId: string;
	refundId: string;
}>({
	id: "payments.refunded",
	label: t("core.payments.refundNotice.label"),
	channels: ["email"],
	optional: false,
	site: async (data) => {
		const refund = await paymentsService.getRefund(data.refundId);
		const payment = await paymentsService.getById(data.paymentId);
		if (!refund || !payment) return null;
		const { resolveRef } = await import("~/core/registry/refs");
		const href = payment.subjectRef
			? await resolveRef(payment.subjectRef)
			: null;
		return {
			text: t("core.payments.refundNotice.subject", {
				amount: formatMoney(refund.amount, payment.currency),
			}),
			href: href ?? "/profile",
			ref: payment.subjectRef ?? undefined,
		};
	},
	render: {
		email: async (data, ctx) => {
			const refund = await paymentsService.getRefund(data.refundId);
			const payment = await paymentsService.getById(data.paymentId);
			if (!refund || !payment)
				throw new Error(`Refund ${data.refundId} not found`);
			const amount = formatMoney(refund.amount, payment.currency);
			return {
				subject: t("core.payments.refundNotice.subject", { amount }),
				react: createElement(PaymentReceiptEmail, {
					baseUrl: ctx.appUrl,
					recipientName: ctx.recipient.name ?? t("core.email.fallbackName"),
					date: formatDate(refund.doneAt ?? refund.createdAt),
					reference: payment.id,
					kind: "refund",
					lines: [
						{
							label: t("core.payments.refundNotice.line"),
							quantity: 1,
							amount,
						},
					],
					total: amount,
					note:
						refund.keptFee > 0
							? t("core.payments.refundNotice.feeKept", {
									fee: formatMoney(refund.keptFee, payment.currency),
								})
							: payment.refundedAmount < payment.amount
								? t("core.payments.refundNotice.stillPaid", {
										amount: formatMoney(
											payment.amount - payment.refundedAmount,
											payment.currency,
										),
									})
								: null,
				}),
			};
		},
	},
});

/** Core's refund handler (queued with the module's `onRefunded`). */
export async function sendRefundNotice(payment: PaymentInfo): Promise<void> {
	if (!payment.refund) return;
	await notify(paymentRefundNotification.id, {
		to: payment.userId,
		data: { paymentId: payment.id, refundId: payment.refund.id },
	});
}
