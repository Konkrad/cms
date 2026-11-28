import { sql } from "drizzle-orm";
import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { users } from "~/core/schema";
import { events } from "./events";

export const APPLICATION_STATUSES = [
	"in_review",
	"accepted",
	"rejected",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/**
 * One person's application to an `application` event (once per person and event). The decision
 * is core's review of `events:application:<id>`; the status here mirrors it (set by the review
 * handlers), so the event page and checkout know who is in.
 */
export const eventApplications = sqliteTable(
	"event_applications",
	{
		id: text("id").primaryKey(),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		status: text("status", { enum: APPLICATION_STATUSES })
			.notNull()
			.default("in_review"),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
		decidedAt: text("decided_at"),
	},
	(table) => [
		uniqueIndex("event_applications_event_user_unique").on(
			table.eventId,
			table.userId,
		),
	],
);
