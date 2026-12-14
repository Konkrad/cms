import { type InferSelectModel, sql } from "drizzle-orm";
import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { defineModuleSchema } from "~/core/schema";

/**
 * The records the site wrote to its PDS: the publication (`type` "publication", `itemId`
 * "site") and one document per public article (`type` "article"). `version` is what was
 * published (an article's `updatedAt`), to update a record only when its item changed.
 */
export const atprotoRecords = sqliteTable(
	"atproto_records",
	{
		type: text("type", { enum: ["publication", "article"] }).notNull(),
		itemId: text("item_id").notNull(),
		rkey: text("rkey").notNull(),
		/** The record's `at://` URI (needs the account's DID). */
		uri: text("uri").notNull(),
		version: text("version").notNull(),
		syncedAt: text("synced_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [primaryKey({ columns: [table.type, table.itemId] })],
);

export default defineModuleSchema({
	tables: { atprotoRecords },
	relations: () => ({}),
});

export type AtprotoRecord = InferSelectModel<typeof atprotoRecords>;
