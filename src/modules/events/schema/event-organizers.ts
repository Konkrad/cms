import { sql } from "drizzle-orm";
import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "~/core/schema";
import { events } from "./events";
import { tickets } from "./tickets";

/**
 * What someone does on an event's team. Only organisers run the event (edit it, see its
 * participants, mark and scan attendance, post updates); volunteers, speakers and crew help at
 * it without any admin access.
 */
export const TEAM_ROLES = [
	"organiser",
	"volunteer",
	"speaker",
	"crew",
] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

/**
 * An event's team besides its creator, for this event only and without a role on its scope.
 * Added by the creator or the scope's managers. `ticketId` is the free team ticket given with
 * the place on the team (it uses one place of its ticket type), if any.
 */
export const eventOrganizers = sqliteTable(
	"event_organizers",
	{
		eventId: text("event_id")
			.notNull()
			.references(() => events.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		role: text("role", { enum: TEAM_ROLES }).notNull().default("organiser"),
		ticketId: text("ticket_id").references(() => tickets.id, {
			onDelete: "set null",
		}),
		addedBy: text("added_by").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [primaryKey({ columns: [table.eventId, table.userId] })],
);
