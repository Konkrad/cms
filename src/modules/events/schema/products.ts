import crypto from "crypto";
import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";
import { events } from "./events";
import { inventoryGroups } from "./inventory-groups";

export const products = sqliteTable("products", {
	id: text("id").primaryKey(),
	eventId: text("event_id")
		.notNull()
		.references(() => events.id, { onDelete: "cascade" }),
	inventoryGroupId: text("inventory_group_id")
		.notNull()
		.references(() => inventoryGroups.id, { onDelete: "cascade" }),
	name: text("name").notNull(),
	price: real("price").notNull(),
	maxQuantity: integer("max_quantity").notNull().default(0),
	participantCapacity: integer("participant_capacity").notNull().default(1),
	features: text("features", { mode: "json" }).notNull().$type<string[]>(),
	imageKey: text("image_key"),
	/** Places taken by paid and free orders. */
	soldQuantity: integer("sold_quantity").notNull().default(0),
	/** Places held by unpaid checkouts until they are paid, fail or expire (#133). */
	heldQuantity: integer("held_quantity").notNull().default(0),
	createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

const baseInsertSchema = createInsertSchema(products);
const baseSelectSchema = createSelectSchema(products);

export const insertProductSchema = baseInsertSchema
	.extend({
		id: z
			.string()
			.uuid()
			.default(() => crypto.randomUUID()),
		price: z.number().min(0),
		maxQuantity: z.number().int().min(0),
		participantCapacity: z.number().int().min(1).default(1),
		features: z.array(z.string()).default([]),
		createdAt: z.string().default(() => new Date().toISOString()),
		updatedAt: z.string().default(() => new Date().toISOString()),
	})
	.partial({
		id: true,
		participantCapacity: true,
		imageKey: true,
		soldQuantity: true,
		heldQuantity: true,
		createdAt: true,
		updatedAt: true,
	});

// Form-compatible version that handles HTML form string inputs
export const formProductSchema = insertProductSchema
	.omit({
		id: true,
		eventId: true,
		soldQuantity: true,
		heldQuantity: true,
		createdAt: true,
		updatedAt: true,
	})
	.extend({
		price: z
			.union([z.string().transform((val) => parseFloat(val)), z.number()])
			.pipe(z.number().min(0, "Price cannot be negative")),
		maxQuantity: z
			.union([
				z.string().transform((val) => parseInt(val, 10)),
				z.number().int(),
			])
			.pipe(z.number().int().min(0, "Max quantity cannot be negative")),
		participantCapacity: z
			.union([
				z.string().transform((val) => parseInt(val, 10)),
				z.number().int(),
			])
			.pipe(z.number().int().min(1, "Participant capacity must be at least 1"))
			.default(1),
		features: z.string().default(""),
		imageKey: z.string().optional().or(z.literal("")),
	});

export const updateProductSchema = baseInsertSchema
	.omit({
		id: true,
		createdAt: true,
		soldQuantity: true,
		heldQuantity: true,
	})
	.partial()
	.extend({
		updatedAt: z.string().default(() => new Date().toISOString()),
	});

export const selectProductSchema = baseSelectSchema;

export type Product = Omit<z.infer<typeof selectProductSchema>, "features"> & {
	features: string[];
};
export type InsertProduct = Omit<
	z.infer<typeof insertProductSchema>,
	"features"
> & {
	features: string[];
};
export type UpdateProduct = Omit<
	z.infer<typeof updateProductSchema>,
	"features"
> & {
	features?: string[];
};
