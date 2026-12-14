import { routeAction$ } from "@qwik.dev/router";
import {
	membershipsService,
	PaymentActionError,
	payments,
	requireModuleAuth,
	t,
} from "~/core";
import { feeSettings, tierLabel } from "./fee";
import { MEMBERSHIP_PATH } from "./notifications";
import { membershipSubscriptionsService } from "./service";

const MODULE = { module: "membership-fees" };

/**
 * Starts the membership fee subscription (#125): a pending subscription at the configured fee
 * (never an amount from the request), then the provider's checkout. The result arrives by
 * webhook only; the browser goes to `checkoutUrl`.
 */
export const useJoinMembership = routeAction$(async (_data, event) => {
	const user = await requireModuleAuth(event, "membership-fees");
	const fee = feeSettings();
	if (fee.amount <= 0) throw event.error(404, "Not found");
	if (!payments.enabled())
		return event.fail(400, { message: t("membership-fees.unavailable") });
	if (await membershipSubscriptionsService.runningOf(user.id))
		return event.fail(400, { message: t("membership-fees.alreadyRunning") });
	if (await membershipsService.hasTier(user.id, fee.tier))
		return event.fail(400, { message: t("membership-fees.alreadyMember") });

	const subscription = await membershipSubscriptionsService.createPending({
		userId: user.id,
		tier: fee.tier,
		amount: fee.amount,
		interval: fee.interval,
	});
	let checkout: { id: string; url: string };
	try {
		checkout = await payments.create(MODULE, {
			kind: "fee",
			refId: subscription.id,
			userId: user.id,
			mode: "subscription",
			lines: [
				{
					label: t("membership-fees.lineLabel", {
						tier: tierLabel(fee.tier),
					}),
					amount: fee.amount,
					quantity: 1,
					interval: fee.interval,
				},
			],
			successPath: MEMBERSHIP_PATH,
			cancelPath: MEMBERSHIP_PATH,
		});
	} catch (error) {
		await membershipSubscriptionsService.deletePending(subscription.id);
		throw error;
	}
	await membershipSubscriptionsService.setPaymentId(
		subscription.id,
		checkout.id,
	);
	return { checkoutUrl: checkout.url };
});

/** The member cancels: the subscription runs until the end of the paid period, then ends. */
export const useCancelMembership = routeAction$(async (_data, event) => {
	const user = await requireModuleAuth(event, "membership-fees");
	const running = await membershipSubscriptionsService.runningOf(user.id);
	if (!running?.paymentId)
		return event.fail(404, { message: t("membership-fees.notRunning") });
	try {
		await payments.cancelOwnSubscription(MODULE, running.paymentId, user.id);
	} catch (error) {
		if (error instanceof PaymentActionError)
			return event.fail(400, { message: error.message });
		throw error;
	}
	return { success: true };
});

/** Undoes a cancellation before the subscription ended: it renews again. */
export const useResumeMembership = routeAction$(async (_data, event) => {
	const user = await requireModuleAuth(event, "membership-fees");
	const running = await membershipSubscriptionsService.runningOf(user.id);
	if (!running?.paymentId)
		return event.fail(404, { message: t("membership-fees.notRunning") });
	try {
		await payments.resumeOwnSubscription(MODULE, running.paymentId, user.id);
	} catch (error) {
		if (error instanceof PaymentActionError)
			return event.fail(400, { message: error.message });
		throw error;
	}
	return { success: true };
});
