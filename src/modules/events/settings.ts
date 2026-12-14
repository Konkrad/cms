import { z } from "zod";

/**
 * Deployment settings of the events module, read as `moduleSettings("events")`. Environment
 * variables `EVENTS_<KEY>`: `EVENTS_ENGAGEMENT_WINDOW`, `EVENTS_CORE_PERCENT`,
 * `EVENTS_REGULAR_PERCENT`, `EVENTS_ENGAGEMENT_MIN_EVENTS`, `EVENTS_SELF_REFUND_HOURS`,
 * `EVENTS_SELF_REFUND_KEEP_FEE`. Pure (zod only): src/env.ts validates it at startup while the
 * module is active.
 */
export const eventsSettings = z.object({
	/**
	 * Statistics: how many of the most recent events a person could have attended (their
	 * chapters' events and global ones) decide how engaged they are.
	 */
	engagementWindow: z.coerce.number().int().min(3).max(100).default(12),
	/** Core: came to at least this share (%) of those events. */
	corePercent: z.coerce.number().int().min(1).max(100).default(50),
	/** Regular: came to at least this share (%), below core. */
	regularPercent: z.coerce.number().int().min(1).max(100).default(25),
	/** New: fewer events they could attend so far than this; not rated yet. */
	engagementMinEvents: z.coerce.number().int().min(1).max(100).default(4),
	/**
	 * Self-service refunds (#74): a buyer may cancel a paid order and get the money back for
	 * this many hours after buying, never once the event has started or a ticket of the order
	 * was scanned. 0 = only platform admins refund.
	 */
	selfRefundHours: z.coerce.number().int().min(0).max(720).default(24),
	/**
	 * Whether a buyer's own refund keeps back the payment provider's processing fee ("true"):
	 * they get everything minus the fee. "false" (default): everything.
	 */
	selfRefundKeepFee: z
		.enum(["true", "false"])
		.default("false")
		.transform((value) => value === "true"),
});
