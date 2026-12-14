import { sql } from "drizzle-orm";
import { sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { users } from "~/core/schema";
import { TEAM_ROLES } from "./event-organizers";
import { events } from "./events";
import { products } from "./products";

/**
 * An invitation to an event's team for someone without an account, by email. The account is
 * created only when they accept (the accept link proves the address, like a login link).
 * `tokenHash` is the SHA-256 of the link's token; a row is deleted when accepted or
 * withdrawn, and a new invitation to the same address replaces it. `productId` is the ticket
 * type of the free team ticket they get on accepting, if any.
 */
export const eventTeamInvites = sqliteTable(
	"event_team_invites",
	{
		id: text("id").primaryKey(),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id, { onDelete: "cascade" }),
		email: text("email").notNull(),
		role: text("role", { enum: TEAM_ROLES }).notNull(),
		productId: text("product_id").references(() => products.id, {
			onDelete: "set null",
		}),
		tokenHash: text("token_hash").notNull().unique(),
		invitedBy: text("invited_by").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
		expiresAt: text("expires_at").notNull(),
	},
	(table) => [
		unique("event_team_invites_event_email").on(table.eventId, table.email),
	],
);
