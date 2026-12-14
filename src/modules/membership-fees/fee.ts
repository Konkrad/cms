import { moduleSettings, t } from "~/core";

/** The fee as configured: minor units per interval (0 = no fee offered), interval and tier. */
export function feeSettings() {
	const s = moduleSettings("membership-fees");
	return {
		amount: Math.round(s.amount * 100),
		interval: s.interval,
		tier: s.tier,
	};
}

/** The tier in the site's language. */
export function tierLabel(tier: "associated" | "full"): string {
	return tier === "full"
		? t("membership-fees.tier.full")
		: t("membership-fees.tier.associated");
}
