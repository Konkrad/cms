import crypto from "crypto";
import { type InferSelectModel, sql } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const badgeDefinitions = sqliteTable("badge_definitions", {
	id: text("id").primaryKey(),
	slug: text("slug").notNull().unique(),
	label: text("label").notNull(),
	description: text("description"),
	createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

const baseInsertSchema = createInsertSchema(badgeDefinitions);

export const insertBadgeDefinitionSchema = baseInsertSchema.extend({
	id: z
		.string()
		.uuid()
		.default(() => crypto.randomUUID()),
	createdAt: z.string().default(() => new Date().toISOString()),
	updatedAt: z.string().default(() => new Date().toISOString()),
});

export const updateBadgeDefinitionSchema = baseInsertSchema
	.omit({ id: true, createdAt: true, updatedAt: true })
	.partial();

export type BadgeDefinition = InferSelectModel<typeof badgeDefinitions>;
export type InsertBadgeDefinition = z.infer<typeof insertBadgeDefinitionSchema>;
