import { z } from "zod";

/**
 * Deployment settings of the membership fees module, read as `moduleSettings("membership-fees")`.
 * Environment variables `MEMBERSHIP_FEES_AMOUNT`, `MEMBERSHIP_FEES_INTERVAL`,
 * `MEMBERSHIP_FEES_TIER`. Pure (zod only): src/env.ts validates it at startup while the module is
 * active.
 */
export const membershipFeesSettings = z.object({
	/** The fee per billing interval in the site's payment currency (major units, `60` = €60). 0 = no fee offered. */
	amount: z.coerce.number().min(0).max(100_000).default(0),
	/** How often the fee is charged. */
	interval: z.enum(["month", "year"]).default("year"),
	/** The membership tier the fee pays for (held while the subscription runs). */
	tier: z.enum(["associated", "full"]).default("full"),
});
