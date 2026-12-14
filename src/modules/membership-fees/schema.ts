import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { defineModuleSchema, payments, users } from "~/core/schema";

export const SUBSCRIPTION_STATUSES = [
	"pending",
	"active",
	"past_due",
	"ended",
	"abandoned",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const MEMBERSHIP_TIERS = ["associated", "full"] as const;
export type MembershipTier = (typeof MEMBERSHIP_TIERS)[number];

/**
 * A member's subscription to the membership fee (#125), the module's record behind a core
 * subscription payment (`paymentId`). `pending` until the first payment arrives (or `abandoned`
 * when the checkout fails or expires), then `active` (a renewal failed: `past_due`) until it
 * `ended`. While it runs the member holds `tier`; `raisedTier` says whether the fee raised it
 * (from `previousTier`, null = none), so only then is it taken back when the subscription ends.
 */
export const membershipSubscriptions = sqliteTable(
	"membership_subscriptions",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		tier: text("tier", { enum: MEMBERSHIP_TIERS }).notNull(),
		status: text("status", { enum: SUBSCRIPTION_STATUSES })
			.notNull()
			.default("pending"),
		paymentId: text("payment_id")
			.unique()
			.references(() => payments.id),
		/** Minor units per interval, as charged (in the payments' currency). */
		amount: integer("amount").notNull(),
		interval: text("interval", { enum: ["month", "year"] }).notNull(),
		raisedTier: integer("raised_tier", { mode: "boolean" })
			.notNull()
			.default(false),
		previousTier: text("previous_tier", { enum: MEMBERSHIP_TIERS }),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
		startedAt: text("started_at"),
		endedAt: text("ended_at"),
	},
	(t) => [index("membership_subscriptions_user_idx").on(t.userId, t.status)],
);

export type MembershipSubscription =
	typeof membershipSubscriptions.$inferSelect;

export default defineModuleSchema({
	tables: { membershipSubscriptions },
	relations: () => ({}),
});
