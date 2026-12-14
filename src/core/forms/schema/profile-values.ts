import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "../../users/schema";
import { formResults } from "./form-results";
import { forms } from "./forms";

/**
 * The cached profile values (#147): one row per marked answer of a result of a form with a
 * profile purpose. A cache only: rebuilt from the stored answers (`form_results.answers`) at
 * any time, never edited directly. `current` marks the rows that count: per person and key,
 * those of their most recent result that has the key.
 */
export const profileValues = sqliteTable(
	"profile_values",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		formId: text("form_id")
			.notNull()
			.references(() => forms.id, { onDelete: "cascade" }),
		resultId: text("result_id")
			.notNull()
			.references(() => formResults.id, { onDelete: "cascade" }),
		key: text("key").notNull(),
		value: text("value").notNull(),
		label: text("label").notNull(),
		question: text("question").notNull(),
		visibility: text("visibility", { enum: ["members", "managers"] }).notNull(),
		/** Order within the result (form order). */
		position: integer("position").notNull(),
		/** When the result was saved. */
		answeredAt: text("answered_at").notNull(),
		current: integer("current", { mode: "boolean" }).notNull().default(false),
	},
	(table) => [
		index("profile_values_user_idx").on(table.userId, table.key),
		index("profile_values_key_idx").on(table.key, table.current, table.value),
		index("profile_values_result_idx").on(table.resultId),
	],
);

/**
 * Which version of each result is in the value table: the result's save time and its form's
 * `updatedAt` (marks changed) when its values were last written. A result without a row, or
 * with an older one, is written again by the `profile-values` schedule.
 */
export const profileValueSources = sqliteTable("profile_value_sources", {
	resultId: text("result_id")
		.primaryKey()
		.references(() => formResults.id, { onDelete: "cascade" }),
	resultAt: text("result_at").notNull(),
	formUpdatedAt: text("form_updated_at").notNull(),
});

export type ProfileValueRow = typeof profileValues.$inferSelect;
