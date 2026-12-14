import { sql } from "drizzle-orm";
import { index, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "~/core/schema";
import { events } from "./events";

/** What an event's money went on (#117); the categories of the cost report. */
export const EVENT_COST_CATEGORIES = [
	"venue",
	"food",
	"material",
	"travel",
	"other",
] as const;
export type EventCostCategory = (typeof EVENT_COST_CATEGORIES)[number];

/**
 * An event's cost report (#117): what the chapter spent on it, one row per cost, entered by
 * its organisers or the scope's managers. Amounts in EUR like ticket prices. Income stays in
 * `transactions`; costs are never negative transactions.
 */
export const eventCosts = sqliteTable(
	"event_costs",
	{
		id: text("id").primaryKey(),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id, { onDelete: "cascade" }),
		category: text("category", { enum: EVENT_COST_CATEGORIES }).notNull(),
		description: text("description").notNull(),
		amount: real("amount").notNull(),
		createdBy: text("created_by")
			.notNull()
			.references(() => users.id),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [index("event_costs_event_id_idx").on(table.eventId)],
);

export type EventCost = typeof eventCosts.$inferSelect;
