import { blob, index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { articles } from "../content/schema/articles";

/**
 * The search index state of each article (src/core/search). `sourceUpdatedAt` is the article's
 * `updatedAt` when its words were last written to the word index (`articles_fts`, an FTS5
 * table created by a custom migration, not modelled here); `embedding` is its vector (float32,
 * little endian) made by `embeddingModel` from the same version, null until the background job
 * made it. A row whose `sourceUpdatedAt` or model is outdated is indexed again.
 */
export const articleSearchIndex = sqliteTable(
	"article_search_index",
	{
		articleId: text("article_id")
			.primaryKey()
			.references(() => articles.id, { onDelete: "cascade" }),
		sourceUpdatedAt: text("source_updated_at").notNull(),
		embedding: blob("embedding", { mode: "buffer" }),
		embeddingModel: text("embedding_model"),
		embeddedAt: text("embedded_at"),
	},
	(table) => [index("article_search_index_model_idx").on(table.embeddingModel)],
);
