/**
 * Membership fees (#125): the first payment starts the subscription and raises the member's tier
 * (never lowers it), a failed renewal makes it past due and tells the member, the end puts back
 * the tier the fee raised (unless it was changed meanwhile), each handler is safe to repeat.
 */
import crypto from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import type { PaymentInfo } from "~/core";
import { db } from "~/core/db/connection";
import { membershipsService } from "~/core/memberships/memberships.service";
import { notificationOutbox } from "~/core/notifications/schema";
import {
	onFeeAbandoned,
	onFeeCanceled,
	onFeePaid,
	onFeePaymentFailed,
	onFeeRenewed,
} from "~/modules/membership-fees/payments";
import { membershipSubscriptionsService } from "~/modules/membership-fees/service";
import { membershipThings } from "~/modules/membership-fees/things";
import { createTestUser, openDb } from "./helpers";

const cleanups: Array<() => void> = [];
afterAll(() => {
	for (const fn of cleanups.splice(0)) fn();
});

async function subscriber() {
	const u = createTestUser();
	cleanups.push(() => {
		const s = openDb();
		s.prepare("DELETE FROM membership_subscriptions WHERE user_id = ?").run(
			u.userId,
		);
		s.prepare("DELETE FROM user_memberships WHERE user_id = ?").run(u.userId);
		s.close();
		u.cleanup();
	});
	const subscription = await membershipSubscriptionsService.createPending({
		userId: u.userId,
		tier: "full",
		amount: 6000,
		interval: "year",
	});
	return { userId: u.userId, subscription };
}

function info(
	refId: string,
	userId: string,
	change: PaymentInfo["change"],
): PaymentInfo {
	return {
		id: crypto.randomUUID(),
		moduleId: "membership-fees",
		kind: "fee",
		refId,
		userId,
		status: "active",
		mode: "subscription",
		amount: 6000,
		currency: "eur",
		subjectRef: null,
		change,
		refundedAmount: 0,
		cancelAt: null,
	};
}

const now = { now: new Date() };
const outboxFor = async (userId: string, id: string) =>
	(await db.select().from(notificationOutbox)).filter(
		(r) => r.notificationId === id && JSON.stringify(r).includes(userId),
	);

describe("membership fee subscription", () => {
	it("raises the tier on the first payment and puts it back when it ends", async () => {
		const { userId, subscription } = await subscriber();
		await onFeePaid(info(subscription.id, userId, "paid"), now);
		await onFeePaid(info(subscription.id, userId, "paid"), now);
		expect(
			await membershipSubscriptionsService.getById(subscription.id),
		).toMatchObject({ status: "active", raisedTier: true, previousTier: null });
		expect((await membershipsService.getByUser(userId))?.tier).toBe("full");
		expect((await membershipThings({ id: userId }))[0]).toMatchObject({
			ref: `membership-fees:subscription:${subscription.id}`,
			when: "current",
			tone: "good",
		});

		await onFeePaymentFailed(info(subscription.id, userId, "payment_failed"));
		await onFeePaymentFailed(info(subscription.id, userId, "payment_failed"));
		expect(
			(await membershipSubscriptionsService.getById(subscription.id))?.status,
		).toBe("past_due");
		expect(
			await outboxFor(userId, "membership-fees.payment-failed"),
		).toHaveLength(1);
		// Still a member while the provider tries again.
		expect((await membershipsService.getByUser(userId))?.tier).toBe("full");
		await onFeeRenewed(info(subscription.id, userId, "renewed"));
		expect(
			(await membershipSubscriptionsService.getById(subscription.id))?.status,
		).toBe("active");

		await onFeeCanceled(info(subscription.id, userId, "canceled"), now);
		await onFeeCanceled(info(subscription.id, userId, "canceled"), now);
		expect(
			(await membershipSubscriptionsService.getById(subscription.id))?.status,
		).toBe("ended");
		expect(await membershipsService.getByUser(userId)).toBeUndefined();
		expect(await outboxFor(userId, "membership-fees.ended")).toHaveLength(1);
		expect((await membershipThings({ id: userId }))[0]).toMatchObject({
			when: "past",
		});
	});

	it("never lowers a higher tier and keeps a tier changed meanwhile", async () => {
		const a = await subscriber();
		await membershipsService.setTier(a.userId, "full");
		await onFeePaid(info(a.subscription.id, a.userId, "paid"), now);
		expect(
			(await membershipSubscriptionsService.getById(a.subscription.id))
				?.raisedTier,
		).toBe(false);
		await onFeeCanceled(info(a.subscription.id, a.userId, "canceled"), now);
		expect((await membershipsService.getByUser(a.userId))?.tier).toBe("full");

		// Raised from associated; an admin changes it to associated meanwhile, then it ends.
		const b = await subscriber();
		await membershipsService.setTier(b.userId, "associated");
		await onFeePaid(info(b.subscription.id, b.userId, "paid"), now);
		expect(
			await membershipSubscriptionsService.getById(b.subscription.id),
		).toMatchObject({ raisedTier: true, previousTier: "associated" });
		expect((await membershipsService.getByUser(b.userId))?.tier).toBe("full");
		await onFeeCanceled(info(b.subscription.id, b.userId, "canceled"), now);
		expect((await membershipsService.getByUser(b.userId))?.tier).toBe(
			"associated",
		);
	});

	it("abandons a checkout that failed or expired", async () => {
		const { userId, subscription } = await subscriber();
		await onFeeAbandoned(info(subscription.id, userId, "expired"));
		expect(
			(await membershipSubscriptionsService.getById(subscription.id))?.status,
		).toBe("abandoned");
		expect(await membershipThings({ id: userId })).toEqual([]);
		// A late payment still counts.
		await onFeePaid(info(subscription.id, userId, "paid"), now);
		expect(
			(await membershipSubscriptionsService.getById(subscription.id))?.status,
		).toBe("active");
	});
});
