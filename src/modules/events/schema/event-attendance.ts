import { sql } from "drizzle-orm";
import { index, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { users } from "~/core/schema";
import { events } from "./events";
import { ticketParticipants } from "./ticket-participants";

export const ATTENDANCE_SOURCES = ["join", "manual"] as const;
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number];

/**
 * Who took part in an event, besides scanned tickets: someone who opened their personal join
 * link in time ("join"), or whom an organiser marked as having come ("manual"). One row per
 * person and event: an account (`userId`) or a ticket's companion without one
 * (`ticketParticipantId`).
 */
export const eventAttendance = sqliteTable(
	"event_attendance",
	{
		id: text("id").primaryKey(),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id, { onDelete: "cascade" }),
		userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
		ticketParticipantId: text("ticket_participant_id").references(
			() => ticketParticipants.id,
			{ onDelete: "cascade" },
		),
		source: text("source", { enum: ATTENDANCE_SOURCES }).notNull(),
		/** The organiser who marked it (manual only). */
		markedBy: text("marked_by").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [
		unique().on(table.eventId, table.userId),
		unique().on(table.eventId, table.ticketParticipantId),
		index("event_attendance_event_idx").on(table.eventId),
	],
);

/**
 * Personal join links of an online or hybrid event: one secret token per person who signed up
 * (an account, or a ticket's companion without one). Opening it in time counts that person and
 * leads to the meeting; the meeting address itself is never shown publicly.
 */
export const eventJoinLinks = sqliteTable(
	"event_join_links",
	{
		id: text("id").primaryKey(),
		token: text("token").notNull().unique(),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id, { onDelete: "cascade" }),
		userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
		ticketParticipantId: text("ticket_participant_id").references(
			() => ticketParticipants.id,
			{ onDelete: "cascade" },
		),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [
		unique().on(table.eventId, table.userId),
		unique().on(table.eventId, table.ticketParticipantId),
	],
);
