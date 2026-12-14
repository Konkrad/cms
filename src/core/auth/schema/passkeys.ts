import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "../../users/schema";

/**
 * Passkeys (WebAuthn credentials, #55): another way to log in besides the email link and code.
 * `id` is the credential id (base64url) the browser sends back on login; `publicKey` is the
 * COSE public key (base64url) the signature is checked with. No secret is stored.
 */
export const passkeys = sqliteTable(
	"passkeys",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		publicKey: text("public_key").notNull(),
		counter: integer("counter").notNull().default(0),
		transports: text("transports", { mode: "json" }).$type<string[]>(),
		/** The person's own label ("iPhone"), shown in their settings. */
		name: text("name").notNull(),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
		lastUsedAt: text("last_used_at"),
	},
	(table) => [index("passkeys_user_idx").on(table.userId)],
);

/**
 * WebAuthn challenges handed out and not yet answered: single use, expiring. `userId` is set
 * when adding a passkey (the logged-in person), null for a login.
 */
export const passkeyChallenges = sqliteTable("passkey_challenges", {
	id: text("id").primaryKey(),
	challenge: text("challenge").notNull(),
	userId: text("user_id"),
	expiresAt: text("expires_at").notNull(),
});

export type Passkey = typeof passkeys.$inferSelect;
