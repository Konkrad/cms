import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { defineModuleSchema } from "~/core/schema";

/**
 * Fediverse following (#7, Fedify). The site's one account signs what it sends with these
 * keys (RSA for HTTP Signatures, which Mastodon checks; Ed25519 for object proofs). Private
 * keys never leave the server; `id` is the account name they belong to.
 */
export const socialWebKeys = sqliteTable("social_web_keys", {
	id: text("id").primaryKey(),
	/** JWKs of each pair, as Fedify exports them. */
	rsaPrivate: text("rsa_private", { mode: "json" }).notNull(),
	rsaPublic: text("rsa_public", { mode: "json" }).notNull(),
	ed25519Private: text("ed25519_private", { mode: "json" }).notNull(),
	ed25519Public: text("ed25519_public", { mode: "json" }).notNull(),
	createdAt: text("created_at").notNull(),
});

/** Remote accounts that follow the site (accepted at once), keyed by their actor IRI. */
export const socialWebFollowers = sqliteTable("social_web_followers", {
	actorId: text("actor_id").primaryKey(),
	inbox: text("inbox").notNull(),
	sharedInbox: text("shared_inbox"),
	/** `@name@host`, for the admin's information. */
	handle: text("handle"),
	followedAt: text("followed_at").notNull(),
});

/**
 * Posts already announced to followers (`note:<id>`), so a later change goes out as an
 * Update and a removal as a Delete; never-announced removals send nothing.
 */
export const socialWebAnnounced = sqliteTable("social_web_announced", {
	itemKey: text("item_key").primaryKey(),
	announcedAt: text("announced_at").notNull(),
});

/** Fedify's key–value store (cached remote documents, idempotence, our own cursors). */
export const socialWebKv = sqliteTable(
	"social_web_kv",
	{
		key: text("key").primaryKey(),
		value: text("value", { mode: "json" }),
		expiresAt: text("expires_at"),
	},
	(t) => [index("social_web_kv_expires_idx").on(t.expiresAt)],
);

/** Fedify's outgoing message queue, drained by the `federation` schedule. */
export const socialWebQueue = sqliteTable(
	"social_web_queue",
	{
		id: text("id").primaryKey(),
		message: text("message", { mode: "json" }).notNull(),
		deliverAfter: text("deliver_after").notNull(),
		/** Times a drain picked it and the processing threw (Fedify retries deliveries itself). */
		failures: integer("failures").notNull().default(0),
		createdAt: text("created_at").notNull(),
	},
	(t) => [index("social_web_queue_due_idx").on(t.deliverAfter)],
);

export default defineModuleSchema({
	tables: {
		socialWebKeys,
		socialWebFollowers,
		socialWebAnnounced,
		socialWebKv,
		socialWebQueue,
	},
	relations: () => ({}),
});
