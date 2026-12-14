import type { MyThing } from "~/contracts/notifications";
import { formatDate, payments, t } from "~/core";
import { tierLabel } from "./fee";
import { MEMBERSHIP_PATH } from "./notifications";
import { membershipSubscriptionsService } from "./service";

type Card = Omit<MyThing, "action" | "update">;

/** "My things": the person's membership fee subscription (the newest one that started). */
export async function membershipThings(user: { id: string }): Promise<Card[]> {
	const [latest] = await membershipSubscriptionsService.startedOf(user.id);
	if (!latest) return [];
	const own = latest.paymentId
		? await payments.statusForOwner(latest.paymentId, user.id)
		: undefined;
	const card: Card = {
		ref: `membership-fees:subscription:${latest.id}`,
		kind: t("membership-fees.things.kind"),
		title: tierLabel(latest.tier),
		href: MEMBERSHIP_PATH,
		date: latest.startedAt,
		when: latest.status === "ended" ? "past" : "current",
		status: t("membership-fees.things.active"),
		tone: "good",
		facts: latest.startedAt
			? [
					t("membership-fees.things.since", {
						date: formatDate(latest.startedAt),
					}),
				]
			: [],
	};
	if (latest.status === "ended") {
		card.status = t("membership-fees.things.ended");
		card.tone = "neutral";
	} else if (latest.status === "past_due") {
		card.status = t("membership-fees.things.pastDue");
		card.tone = "bad";
	} else if (own?.cancelAt) {
		card.status = t("membership-fees.things.endsOn", {
			date: formatDate(own.cancelAt),
		});
		card.tone = "waiting";
	}
	return [card];
}
