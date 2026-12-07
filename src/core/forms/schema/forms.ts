import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { scopes } from "../../scopes/schema/scopes";
import { users } from "../../users/schema";

/** A SurveyJS form definition (`pages[].elements[]` of questions). */
export type FormSchema = Record<string, any>;

/**
 * A form (spec 4.10), owned by a scope (site-wide forms belong to the root). The question
 * schema is SurveyJS JSON, edited in the admin form builder. `purpose` marks a form used by a
 * workflow (`core.onboarding`, `events.proposal`, …; declared by core or a module manifest's
 * `forms`); each purpose has one form, owned by the root, empty until admins add questions.
 * A form with at least one result is locked: its schema can no longer change (a survey is
 * duplicated instead; workflow forms are never copied).
 */
export const forms = sqliteTable(
	"forms",
	{
		id: text("id").primaryKey(),
		scopeId: text("scope_id")
			.notNull()
			.references(() => scopes.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		slug: text("slug").notNull(),
		description: text("description"),
		schema: text("schema", { mode: "json" }).$type<FormSchema>().notNull(),
		purpose: text("purpose"),
		// Public survey pages: "private" needs a login, "public" takes guest answers (ALTCHA).
		visibility: text("visibility", { enum: ["private", "public"] })
			.notNull()
			.default("private"),
		// A user may change their answers (the onboarding survey); otherwise one answer per user.
		allowResubmission: integer("allow_resubmission", { mode: "boolean" })
			.notNull()
			.default(false),
		createdBy: text("created_by").references(() => users.id, {
			onDelete: "set null",
		}),
		createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
		updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
	},
	(table) => [
		index("forms_scope_idx").on(table.scopeId),
		index("forms_purpose_idx").on(table.purpose),
	],
);

export type Form = typeof forms.$inferSelect;
export type NewForm = typeof forms.$inferInsert;
