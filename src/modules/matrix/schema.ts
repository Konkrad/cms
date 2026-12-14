import { type InferSelectModel, sql } from "drizzle-orm";
import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { defineModuleSchema, scopes } from "~/core/schema";

/**
 * The Matrix room of a scope. The root scope's row is the organisation's space, which holds
 * every other room.
 */
export const matrixRooms = sqliteTable("matrix_rooms", {
	scopeId: text("scope_id")
		.primaryKey()
		.references(() => scopes.id, { onDelete: "cascade" }),
	roomId: text("room_id").notNull(),
	/** The name last set on the room, to rename it when the scope is renamed. */
	name: text("name").notNull(),
	createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

/**
 * Who the bot invited to a scope's room, with the Matrix ID it used. No reference to `users`:
 * the row must outlive a deleted account so its Matrix user can be removed from the room.
 */
export const matrixInvites = sqliteTable(
	"matrix_invites",
	{
		scopeId: text("scope_id")
			.notNull()
			.references(() => scopes.id, { onDelete: "cascade" }),
		userId: text("user_id").notNull(),
		matrixId: text("matrix_id").notNull(),
		invitedAt: text("invited_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [primaryKey({ columns: [table.scopeId, table.userId] })],
);

export default defineModuleSchema({
	tables: { matrixRooms, matrixInvites },
	relations: () => ({}),
});

export type MatrixRoom = InferSelectModel<typeof matrixRooms>;
export type MatrixInvite = InferSelectModel<typeof matrixInvites>;
