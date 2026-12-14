import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "~/core";
import {
	type MembershipSubscription,
	type MembershipTier,
	membershipSubscriptions,
	type SubscriptionStatus,
} from "./schema";

/** Moves a subscription from one of `from` to `to`; the updated row when this call did it. */
async function move(
	id: string,
	from: SubscriptionStatus[],
	set: Partial<MembershipSubscription> & { status: SubscriptionStatus },
): Promise<MembershipSubscription | undefined> {
	const [row] = await db
		.update(membershipSubscriptions)
		.set(set)
		.where(
			and(
				eq(membershipSubscriptions.id, id),
				inArray(membershipSubscriptions.status, from),
			),
		)
		.returning();
	return row;
}

/** The `membership_subscriptions` table. Server-only. */
export const membershipSubscriptionsService = {
	async createPending(data: {
		userId: string;
		tier: MembershipTier;
		amount: number;
		interval: "month" | "year";
	}): Promise<MembershipSubscription> {
		const [row] = await db
			.insert(membershipSubscriptions)
			.values({
				id: crypto.randomUUID(),
				...data,
				status: "pending",
				createdAt: new Date().toISOString(),
			})
			.returning();
		return row;
	},

	async setPaymentId(id: string, paymentId: string): Promise<void> {
		await db
			.update(membershipSubscriptions)
			.set({ paymentId })
			.where(eq(membershipSubscriptions.id, id));
	},

	/** Removes a pending subscription whose checkout could not be created. */
	async deletePending(id: string): Promise<void> {
		await db
			.delete(membershipSubscriptions)
			.where(
				and(
					eq(membershipSubscriptions.id, id),
					eq(membershipSubscriptions.status, "pending"),
				),
			);
	},

	async getById(id: string): Promise<MembershipSubscription | undefined> {
		const [row] = await db
			.select()
			.from(membershipSubscriptions)
			.where(eq(membershipSubscriptions.id, id));
		return row;
	},

	/** The user's running subscription (active or past due), if any. */
	async runningOf(userId: string): Promise<MembershipSubscription | undefined> {
		const [row] = await db
			.select()
			.from(membershipSubscriptions)
			.where(
				and(
					eq(membershipSubscriptions.userId, userId),
					inArray(membershipSubscriptions.status, ["active", "past_due"]),
				),
			)
			.orderBy(desc(membershipSubscriptions.createdAt))
			.limit(1);
		return row;
	},

	/** The user's subscriptions that started, newest first (their "My things" card). */
	async startedOf(userId: string): Promise<MembershipSubscription[]> {
		return db
			.select()
			.from(membershipSubscriptions)
			.where(
				and(
					eq(membershipSubscriptions.userId, userId),
					inArray(membershipSubscriptions.status, [
						"active",
						"past_due",
						"ended",
					]),
				),
			)
			.orderBy(desc(membershipSubscriptions.createdAt));
	},

	/** Pending → active (first payment); a late payment of an abandoned checkout counts too. */
	activate(
		id: string,
		set: {
			raisedTier: boolean;
			previousTier: MembershipTier | null;
			startedAt: string;
		},
	) {
		return move(id, ["pending", "abandoned"], { status: "active", ...set });
	},

	/** Pending → abandoned (the checkout failed or expired). */
	abandon(id: string) {
		return move(id, ["pending"], { status: "abandoned" });
	},

	/** Active ↔ past due (a renewal was paid / could not be charged); undefined if it was already. */
	setRunningStatus(id: string, status: "active" | "past_due") {
		return move(id, [status === "active" ? "past_due" : "active"], {
			status,
		});
	},

	/** Ended (canceled, or the provider gave up charging); once. */
	end(id: string, endedAt: string) {
		return move(id, ["pending", "active", "past_due"], {
			status: "ended",
			endedAt,
		});
	},
};
