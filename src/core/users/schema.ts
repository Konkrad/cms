import crypto from "crypto";
import { sql } from "drizzle-orm";
import { relations } from "drizzle-orm/_relations";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

export const users = sqliteTable("users", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	familyName: text("family_name").notNull(),

	loginId: text("login_id"),
	city: text("city"),
	/** Country of residence as an ISO 3166-1 alpha-2 code ("DE"); shown by name with `formatCountry`. */
	countryCode: text("country_code"),
	longitude: text("longitude"),
	latitude: text("latitude"),
	/** First year of the birth period the person chose (`birth-period.ts`); never the exact year. */
	birthPeriod: integer("birth_period"),
	sex: text("sex"),
	profilePicture: text("profile_picture"),
	profilePictureSmall: text("profile_picture_small"),
	createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const usersRelations = relations(users, ({ many }) => ({
	sessions: many(sessions),
}));

import { sessions } from "../auth/schema/sessions";

const baseInsertSchema = createInsertSchema(users);
const baseSelectSchema = createSelectSchema(users);

export const insertUserSchema = baseInsertSchema
	.extend({
		id: z
			.string()
			.uuid()
			.default(() => crypto.randomUUID()),
		createdAt: z.string().default(() => new Date().toISOString()),
		updatedAt: z.string().default(() => new Date().toISOString()),
	})
	.partial({
		id: true,
		createdAt: true,
		updatedAt: true,
	});

export const updateUserSchema = baseInsertSchema
	.omit({
		id: true,
		createdAt: true,
	})
	.partial()
	.extend({
		updatedAt: z
			.string()
			.default(() => new Date().toISOString())
			.optional(),
	});

export const selectUserSchema = baseSelectSchema;

export type User = z.infer<typeof selectUserSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type UpdateUser = z.infer<typeof updateUserSchema>;
