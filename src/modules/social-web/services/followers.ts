import { count, desc, eq, inArray, lt } from "drizzle-orm";
import { db } from "~/core";
import {
	socialWebAnnounced,
	socialWebFollowers,
	socialWebKeys,
} from "../schema";

export interface Follower {
	actorId: string;
	inbox: string;
	sharedInbox: string | null;
	handle: string | null;
	followedAt: string;
}

/** The site account's followers on other servers (public information on those servers). */
export const followersService = {
	async add(follower: Omit<Follower, "followedAt">): Promise<void> {
		await db
			.insert(socialWebFollowers)
			.values({ ...follower, followedAt: new Date().toISOString() })
			.onConflictDoUpdate({
				target: socialWebFollowers.actorId,
				set: {
					inbox: follower.inbox,
					sharedInbox: follower.sharedInbox,
					handle: follower.handle,
				},
			});
	},

	async remove(actorId: string): Promise<void> {
		await db
			.delete(socialWebFollowers)
			.where(eq(socialWebFollowers.actorId, actorId));
	},

	async count(): Promise<number> {
		const [row] = await db.select({ n: count() }).from(socialWebFollowers);
		return row?.n ?? 0;
	},

	/**
	 * Newest first; `cursor` is the `followedAt` of the last one of the previous page. A null
	 * `limit` returns everyone (delivery to all followers).
	 */
	async page(
		limit: number | null,
		cursor: string | null,
	): Promise<{ followers: Follower[]; next: string | null }> {
		const query = db
			.select()
			.from(socialWebFollowers)
			.where(cursor ? lt(socialWebFollowers.followedAt, cursor) : undefined)
			.orderBy(desc(socialWebFollowers.followedAt));
		if (limit === null) return { followers: await query, next: null };
		const rows = await query.limit(limit + 1);
		const followers = rows.slice(0, limit);
		return {
			followers,
			next: rows.length > limit ? (followers.at(-1)?.followedAt ?? null) : null,
		};
	},
};

/** The account's stored key pairs (JWKs). Never returned by any loader or page. */
export const keysService = {
	async get(accountId: string) {
		return db.query.socialWebKeys.findFirst({ where: { id: accountId } });
	},

	/** Stores the first pair made for the account; a concurrent first run keeps the winner's. */
	async save(row: typeof socialWebKeys.$inferInsert): Promise<void> {
		await db.insert(socialWebKeys).values(row).onConflictDoNothing();
	},
};

/** Which posts the followers have already been sent (Create vs Update, Delete or nothing). */
export const announcedService = {
	async which(keys: readonly string[]): Promise<Set<string>> {
		if (!keys.length) return new Set();
		const rows = await db
			.select({ key: socialWebAnnounced.itemKey })
			.from(socialWebAnnounced)
			.where(inArray(socialWebAnnounced.itemKey, [...keys]));
		return new Set(rows.map((r) => r.key));
	},

	async mark(key: string): Promise<void> {
		await db
			.insert(socialWebAnnounced)
			.values({ itemKey: key, announcedAt: new Date().toISOString() })
			.onConflictDoNothing();
	},

	async forget(key: string): Promise<void> {
		await db
			.delete(socialWebAnnounced)
			.where(eq(socialWebAnnounced.itemKey, key));
	},
};
