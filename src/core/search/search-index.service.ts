import { eq, isNull, ne, or, sql } from "drizzle-orm";
import { toPlainText } from "~/core/content/content-items";
import { articles } from "~/core/content/schema/articles";
import { db } from "~/core/db/connection";
import { articleSearchIndex } from "./schema";

/**
 * Keeps the word index of articles up to date (server-only). The articles service calls
 * `syncArticle` when an article is saved and `removeArticle` when it is deleted; the
 * `search-index` schedule catches up articles written another way (before search existed,
 * imports) and removes words of deleted articles.
 */
export const searchIndexService = {
	/** Writes the article's title and plain text to the word index. */
	async syncArticle(id: string): Promise<void> {
		const article = await db.query.articles.findFirst({ where: { id } });
		if (!article) return this.removeArticle(id);
		db.transaction((tx) => {
			tx.run(sql`DELETE FROM articles_fts WHERE article_id = ${id}`);
			tx.run(
				sql`INSERT INTO articles_fts (article_id, title, body) VALUES (${id}, ${article.title}, ${toPlainText(article.body)})`,
			);
			tx.insert(articleSearchIndex)
				.values({ articleId: id, sourceUpdatedAt: article.updatedAt })
				.onConflictDoUpdate({
					target: articleSearchIndex.articleId,
					set: { sourceUpdatedAt: article.updatedAt },
				})
				.run();
		});
	},

	/** Removes a deleted article's words (its index row goes with the article). */
	async removeArticle(id: string): Promise<void> {
		db.run(sql`DELETE FROM articles_fts WHERE article_id = ${id}`);
	},

	/** One run of the `search-index` schedule; returns how many articles were (re)indexed. */
	async indexPending(): Promise<number> {
		const stale = await db
			.select({ id: articles.id })
			.from(articles)
			.leftJoin(
				articleSearchIndex,
				eq(articleSearchIndex.articleId, articles.id),
			)
			.where(
				or(
					isNull(articleSearchIndex.articleId),
					ne(articleSearchIndex.sourceUpdatedAt, articles.updatedAt),
				),
			);
		for (const { id } of stale) await this.syncArticle(id);
		db.run(
			sql`DELETE FROM articles_fts WHERE article_id NOT IN (SELECT id FROM articles)`,
		);
		return stale.length;
	},
};
