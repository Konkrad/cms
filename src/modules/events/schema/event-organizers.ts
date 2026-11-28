import { sql } from "drizzle-orm";
import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "~/core/schema";
import { events } from "./events";

/**
 * People who run one event besides its creator, without a role on its scope: they edit it, see
 * its participants, mark and scan attendance and post updates, for this event only. Added by
 * the creator or the scope's managers.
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
		addedBy: text("added_by").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [primaryKey({ columns: [table.eventId, table.userId] })],
);
