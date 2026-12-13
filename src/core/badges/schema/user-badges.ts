import crypto from "crypto";
import { type InferSelectModel, sql } from "drizzle-orm";
import { sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users } from "../../users/schema";

export const BADGE_SOURCES = ["manual", "qualification", "rule"] as const;
export type BadgeSource = (typeof BADGE_SOURCES)[number];

export const userBadges = sqliteTable(
	"user_badges",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id),
		slug: text("slug").notNull(),
		label: text("label").notNull(),
		// Who gave it: an admin by hand, an approved qualification, or a module's rule (events).
		// Only manual badges can be taken away in the admin; the others follow their source.
		source: text("source", { enum: BADGE_SOURCES }).notNull(),
		sourceId: text("source_id"),
		grantedBy: text("granted_by").references(() => users.id),
		grantedAt: text("granted_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(t) => [unique().on(t.userId, t.slug)],
);

const baseInsertSchema = createInsertSchema(userBadges);

export const insertUserBadgeSchema = baseInsertSchema.extend({
	id: z
		.string()
		.uuid()
		.default(() => crypto.randomUUID()),
	grantedAt: z.string().default(() => new Date().toISOString()),
});

export const updateUserBadgeSchema = baseInsertSchema
	.omit({ id: true, grantedAt: true })
	.partial();

export type UserBadge = InferSelectModel<typeof userBadges>;
export type InsertUserBadge = z.infer<typeof insertUserBadgeSchema>;
export type UpdateUserBadge = z.infer<typeof updateUserBadgeSchema>;
