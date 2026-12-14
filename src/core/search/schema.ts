import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { articles } from "../content/schema/articles";
import { notes } from "../content/schema/notes";
import { users } from "../users/schema";

/**
 * Which version of each article is in the word index (`articles_fts`, an FTS5 table created
 * by a custom migration, not modelled here): `sourceUpdatedAt` is the article's `updatedAt`
 * when its words were last written. An article without a row, or with an older one, is
 * indexed again by the `search-index` schedule.
 */
export const articleSearchIndex = sqliteTable("article_search_index", {
	articleId: text("article_id")
		.primaryKey()
		.references(() => articles.id, { onDelete: "cascade" }),
	sourceUpdatedAt: text("source_updated_at").notNull(),
});

/** The same for notes (`notes_fts`, #149). */
export const noteSearchIndex = sqliteTable("note_search_index", {
	noteId: text("note_id")
		.primaryKey()
		.references(() => notes.id, { onDelete: "cascade" }),
	sourceUpdatedAt: text("source_updated_at").notNull(),
});

/**
 * Which profiles are in the word index (`people_fts`, #149): only members with a membership
 * tier, with their name and the profile values marked for members. `text` is what was
 * written; a profile whose text changed (name, answers, tier) is written again by the
 * `search-index` schedule.
 */
export const personSearchIndex = sqliteTable("person_search_index", {
	userId: text("user_id")
		.primaryKey()
		.references(() => users.id, { onDelete: "cascade" }),
	text: text("text").notNull(),
});
