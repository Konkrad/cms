import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "~/core/db/connection";
import { type UserUpdateRow, userUpdates } from "~/core/notifications/schema";

/** A user's "Updates" (in-site copies of their notifications). Server-only. */
export const userUpdatesService = {
	async insertMany(rows: (typeof userUpdates.$inferInsert)[]): Promise<void> {
		if (rows.length === 0) return;
		await db.insert(userUpdates).values(rows);
	},

	/** The user's newest updates first. */
	async listForUser(userId: string, limit: number): Promise<UserUpdateRow[]> {
		return db
			.select()
			.from(userUpdates)
			.where(eq(userUpdates.userId, userId))
			.orderBy(desc(userUpdates.createdAt))
			.limit(limit);
	},

	async unreadCount(userId: string): Promise<number> {
		const [row] = await db
			.select({ n: count() })
			.from(userUpdates)
			.where(and(eq(userUpdates.userId, userId), isNull(userUpdates.readAt)));
		return Number(row?.n ?? 0);
	},

	/** One of the user's own updates (null for anyone else's). */
	async getOwn(userId: string, id: string): Promise<UserUpdateRow | null> {
		const [row] = await db
			.select()
			.from(userUpdates)
			.where(and(eq(userUpdates.id, id), eq(userUpdates.userId, userId)))
			.limit(1);
		return row ?? null;
	},

	async markRead(userId: string, id: string, now = new Date()): Promise<void> {
		await db
			.update(userUpdates)
			.set({ readAt: now.toISOString() })
			.where(
				and(
					eq(userUpdates.id, id),
					eq(userUpdates.userId, userId),
					isNull(userUpdates.readAt),
				),
			);
	},

	async markAllRead(userId: string, now = new Date()): Promise<void> {
		await db
			.update(userUpdates)
			.set({ readAt: now.toISOString() })
			.where(and(eq(userUpdates.userId, userId), isNull(userUpdates.readAt)));
	},
};
