import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { BlockData } from "../content/schema/shared";
import { users } from "../users/schema";

/**
 * Who wants the newsletter (#40). Opt-in: a member gets it only after ticking it in their
 * settings. `syncedAt` older than `changedAt` (or null) means the newsletter platform does
 * not know the change yet; the `newsletter` schedule pushes it.
 */
export const newsletterSubscriptions = sqliteTable("newsletter_subscriptions", {
	userId: text("user_id")
		.primaryKey()
		.references(() => users.id, { onDelete: "cascade" }),
	subscribed: integer("subscribed", { mode: "boolean" }).notNull(),
	changedAt: text("changed_at").notNull(),
	syncedAt: text("synced_at"),
	/** Last error of the platform for this person, cleared when a sync succeeds. */
	syncError: text("sync_error"),
});

export const NEWSLETTER_STATUSES = [
	"draft",
	"queued",
	"sent",
	"failed",
] as const;
export type NewsletterStatus = (typeof NEWSLETTER_STATUSES)[number];

/**
 * One newsletter issue: a subject and email blocks laid out in the admin builder. "Send"
 * queues it; the `newsletter` schedule hands it to the platform as a campaign to the
 * subscriber list and stores the platform's id. A sent issue is not edited any more.
 */
export const newsletterIssues = sqliteTable("newsletter_issues", {
	id: text("id").primaryKey(),
	subject: text("subject").notNull(),
	/** The short line mail apps show after the subject. */
	preheader: text("preheader").notNull().default(""),
	content: text("content", { mode: "json" })
		.$type<BlockData[]>()
		.notNull()
		.default(sql`'[]'`),
	status: text("status", { enum: NEWSLETTER_STATUSES })
		.notNull()
		.default("draft"),
	/** Platform id (`brevo`) and its campaign id, once sent. */
	provider: text("provider"),
	providerRef: text("provider_ref"),
	error: text("error"),
	createdBy: text("created_by").references(() => users.id, {
		onDelete: "set null",
	}),
	createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	queuedAt: text("queued_at"),
	sentAt: text("sent_at"),
});

export type NewsletterIssue = typeof newsletterIssues.$inferSelect;
