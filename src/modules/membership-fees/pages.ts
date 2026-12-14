import type { MembershipFeePageData } from "~/contracts/membership-fees";
import {
	definePage,
	formatDate,
	formatMoney,
	membershipsService,
	payments,
	requireAuth,
} from "~/core";
import { feeSettings, tierLabel } from "./fee";
import { membershipSubscriptionsService } from "./service";

/** How the checkout the viewer came back from stands (the return itself proves nothing). */
async function returnedFrom(
	paymentId: string | null,
	userId: string,
): Promise<MembershipFeePageData["returned"]> {
	if (!paymentId) return null;
	const status = (await payments.statusForOwner(paymentId, userId))?.status;
	if (!status) return null;
	if (status === "pending") return "waiting";
	if (status === "failed" || status === "expired") return "failed";
	return "done";
}

/** The membership fee (#125): what it costs, and the viewer's subscription to manage. */
export const membershipPage = definePage({
	id: "membership-fees.page",
	path: "/membership",
	async load(event): Promise<MembershipFeePageData> {
		const user = await requireAuth(event);
		const fee = feeSettings();
		// No fee configured: nothing to offer.
		if (fee.amount <= 0) throw event.error(404, "Not found");
		const running = await membershipSubscriptionsService.runningOf(user.id);
		const own = running?.paymentId
			? await payments.statusForOwner(running.paymentId, user.id)
			: undefined;
		let state: MembershipFeePageData["state"] = "join";
		if (running)
			state =
				running.status === "past_due"
					? "past_due"
					: own?.cancelAt
						? "canceling"
						: "active";
		else if (await membershipsService.hasTier(user.id, fee.tier))
			state = "member";
		return {
			fee: formatMoney(fee.amount, payments.currency()),
			interval: fee.interval,
			tierLabel: tierLabel(fee.tier),
			state,
			since: running?.startedAt ? formatDate(running.startedAt) : null,
			endsOn: own?.cancelAt ? formatDate(own.cancelAt) : null,
			returned: await returnedFrom(
				event.url.searchParams.get("payment"),
				user.id,
			),
		};
	},
});

export const membershipFeesPages = [membershipPage];
