import crypto from "crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "~/core/db/connection";
import {
	insertUserMembershipSchema,
	type UserMembership,
	userMemberships,
} from "~/core/memberships/schema";

const TIER_RANK: Record<string, number> = { associated: 1, full: 2 };

/** Whether a membership still counts: it has no end date or the end date is still ahead. */
export function isMembershipActive(
	membership: Pick<UserMembership, "expiresAt">,
	now: Date = new Date(),
): boolean {
	if (!membership.expiresAt) return true;
	const end = new Date(membership.expiresAt);
	return Number.isNaN(end.getTime()) || end > now;
}

/**
 * The users whose membership counts now (no end date, or one still ahead), as a subquery for
 * listings of members (directory, search); the same rule as `isMembershipActive`.
 */
export function activeMemberIds() {
	const end = userMemberships.expiresAt;
	return db
		.select({ id: userMemberships.userId })
		.from(userMemberships)
		.where(
			sql`${end} IS NULL OR julianday(${end}) IS NULL OR julianday(${end}) > julianday('now')`,
		);
}

export const membershipsService = {
	/** The stored membership, also one whose end date has passed (admin views). */
	async getByUser(userId: string): Promise<UserMembership | undefined> {
		return db.query.userMemberships.findFirst({ where: { userId } });
	},

	/** The membership that counts now; an expired one counts as none. */
	async getActiveByUser(
		userId: string,
		now: Date = new Date(),
	): Promise<UserMembership | undefined> {
		const membership = await this.getByUser(userId);
		return membership && isMembershipActive(membership, now)
			? membership
			: undefined;
	},

	async getAll(): Promise<UserMembership[]> {
		return db.query.userMemberships.findMany({
			orderBy: { createdAt: "desc" },
		});
	},

	/**
	 * Sets the tier and its end date (`expiresAt`, an ISO date; null = no end). Left out, the
	 * stored end date stays.
	 */
	async setTier(
		userId: string,
		tier: "associated" | "full",
		grantedBy?: string,
		notes?: string,
		expiresAt?: string | null,
	): Promise<UserMembership> {
		const existing = await this.getByUser(userId);
		if (existing) {
			const [row] = await db
				.update(userMemberships)
				.set({
					tier,
					grantedBy: grantedBy ?? null,
					grantedAt: new Date().toISOString(),
					notes: notes ?? null,
					...(expiresAt !== undefined ? { expiresAt } : {}),
					updatedAt: new Date().toISOString(),
				} as any)
				.where(eq(userMemberships.userId, userId))
				.returning();
			return row;
		}
		const validated = insertUserMembershipSchema.parse({
			id: crypto.randomUUID(),
			userId,
			tier,
			grantedBy: grantedBy ?? null,
			notes: notes ?? null,
			expiresAt: expiresAt ?? null,
		});
		const [row] = await db
			.insert(userMemberships)
			.values(validated as any)
			.returning();
		return row;
	},

	/**
	 * Raises the tier, never lowers it. An expired membership counts as none, so it is
	 * replaced by one without an end date; a running one keeps its end date.
	 */
	async upgradeIfHigher(
		userId: string,
		tier: "associated" | "full",
	): Promise<void> {
		const existing = await this.getByUser(userId);
		const active = existing && isMembershipActive(existing);
		const currentRank = active ? (TIER_RANK[existing.tier] ?? 0) : 0;
		const newRank = TIER_RANK[tier] ?? 0;
		if (newRank > currentRank) {
			await this.setTier(
				userId,
				tier,
				undefined,
				undefined,
				active ? undefined : null,
			);
		}
	},

	async removeMembership(userId: string): Promise<void> {
		await db.delete(userMemberships).where(eq(userMemberships.userId, userId));
	},

	/** Whether the person holds at least this tier now (an expired membership is none). */
	async hasTier(
		userId: string,
		minTier: "associated" | "full",
		now: Date = new Date(),
	): Promise<boolean> {
		const membership = await this.getActiveByUser(userId, now);
		if (!membership) return false;
		const currentRank = TIER_RANK[membership.tier] ?? 0;
		const requiredRank = TIER_RANK[minTier] ?? 0;
		return currentRank >= requiredRank;
	},
};
