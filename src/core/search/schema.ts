import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { articles } from "../content/schema/articles";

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
