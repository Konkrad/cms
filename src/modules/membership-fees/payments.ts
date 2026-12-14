import type { PaymentInfo } from "~/core";
import { membershipsService, notify } from "~/core";
import {
	membershipEndedNotification,
	paymentFailedNotification,
} from "./notifications";
import type { MembershipTier } from "./schema";
import { membershipSubscriptionsService } from "./service";

/**
 * Payment handlers of the membership fee (manifest `payments.fee`, #125). `payment.refId` is the
 * subscription. Core calls each once per change and retries until it succeeds (also while the
 * module is inactive), so every step is safe to repeat. Server-only.
 */

const RANK: Record<MembershipTier, number> = { associated: 1, full: 2 };

async function subscriptionOf(payment: PaymentInfo) {
	const subscription = await membershipSubscriptionsService.getById(
		payment.refId,
	);
	if (!subscription)
		throw new Error(`Membership subscription ${payment.refId} not found`);
	return subscription;
}

/** First payment: the subscription runs and the member holds its tier (raised if lower). */
export async function onFeePaid(
	payment: PaymentInfo,
	{ now }: { now: Date },
): Promise<void> {
	const subscription = await subscriptionOf(payment);
	if (
		subscription.status !== "pending" &&
		subscription.status !== "abandoned"
	) {
		// A retry after a crash between the two steps: the tier is raised (idempotent).
		if (subscription.status === "active" && subscription.raisedTier)
			await membershipsService.upgradeIfHigher(
				subscription.userId,
				subscription.tier,
			);
		return;
	}
	const current = await membershipsService.getByUser(subscription.userId);
	const currentTier = (current?.tier ?? null) as MembershipTier | null;
	const raise = !currentTier || RANK[currentTier] < RANK[subscription.tier];
	const activated = await membershipSubscriptionsService.activate(
		subscription.id,
		{
			raisedTier: raise,
			previousTier: raise ? currentTier : null,
			startedAt: now.toISOString(),
		},
	);
	if (activated && raise)
		await membershipsService.setTier(subscription.userId, subscription.tier);
}

/** The checkout failed or expired: nothing runs. */
export async function onFeeAbandoned(payment: PaymentInfo): Promise<void> {
	await membershipSubscriptionsService.abandon(
		(await subscriptionOf(payment)).id,
	);
}

/** A later period was paid (also after a failed attempt). */
export async function onFeeRenewed(payment: PaymentInfo): Promise<void> {
	await membershipSubscriptionsService.setRunningStatus(
		(await subscriptionOf(payment)).id,
		"active",
	);
}

/** A renewal could not be charged: the provider tries again; the member is told. */
export async function onFeePaymentFailed(payment: PaymentInfo): Promise<void> {
	const subscription = await subscriptionOf(payment);
	const moved = await membershipSubscriptionsService.setRunningStatus(
		subscription.id,
		"past_due",
	);
	if (moved)
		await notify(paymentFailedNotification.id, {
			to: subscription.userId,
			data: { subscriptionId: subscription.id },
		});
}

/**
 * Ended (canceled by the member at the end of the paid period, by an admin, or by the provider
 * after failed renewals): a tier the fee raised goes back to what it was, unless someone changed
 * it meanwhile (an admin, a qualification).
 */
export async function onFeeCanceled(
	payment: PaymentInfo,
	{ now }: { now: Date },
): Promise<void> {
	const subscription = await subscriptionOf(payment);
	const justEnded = await membershipSubscriptionsService.end(
		subscription.id,
		now.toISOString(),
	);
	// A retry after a crash: the tier is still put back (idempotent), the notice not sent again.
	const ended =
		justEnded ?? (subscription.status === "ended" ? subscription : undefined);
	if (!ended) return;
	// A newer subscription that runs keeps the tier.
	const running = await membershipSubscriptionsService.runningOf(ended.userId);
	if (ended.raisedTier && !running) {
		const current = await membershipsService.getByUser(ended.userId);
		if (current?.tier === ended.tier) {
			if (ended.previousTier)
				await membershipsService.setTier(ended.userId, ended.previousTier);
			else await membershipsService.removeMembership(ended.userId);
		}
	}
	if (justEnded && subscription.status !== "pending")
		await notify(membershipEndedNotification.id, {
			to: ended.userId,
			data: { subscriptionId: ended.id, endedAt: now.toISOString() },
		});
}
