import { and, eq, isNull, ne, or, sql } from "drizzle-orm";
import { toPlainText } from "~/core/content/content-items";
import { articles } from "~/core/content/schema/articles";
import { db } from "~/core/db/connection";
import { getEmbedder, vectorToBlob } from "./embeddings";
import { articleSearchIndex } from "./schema";

/**
 * Keeps the search index of articles up to date (server-only). The word index is written when
 * an article is saved (the articles service calls `syncArticle`); vectors are made by the
 * `search-index` schedule, so saving never waits for the model. The schedule also catches up
 * articles written before the index existed and removes words of deleted articles.
 */

/** The text an article is found by: its title and its body as plain text. */
export function articleText(article: { title: string; body: string }): string {
	return `${article.title}\n${toPlainText(article.body)}`;
}

export const searchIndexService = {
	/** Writes the article's words to the word index; its vector is made again later. */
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
					set: {
						sourceUpdatedAt: article.updatedAt,
						embedding: null,
						embeddingModel: null,
						embeddedAt: null,
					},
				})
				.run();
		});
	},

	/** Removes a deleted article's words (its index row goes with the article). */
	async removeArticle(id: string): Promise<void> {
		db.run(sql`DELETE FROM articles_fts WHERE article_id = ${id}`);
	},

	/**
	 * One run of the `search-index` schedule: words of articles that are missing or outdated,
	 * words of deleted articles removed, then vectors for up to `batch` articles.
	 */
	async indexPending(batch = 25): Promise<{ words: number; vectors: number }> {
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

		const embedder = await getEmbedder();
		if (!embedder) return { words: stale.length, vectors: 0 };
		const pending = await db
			.select({
				id: articles.id,
				title: articles.title,
				body: articles.body,
				sourceUpdatedAt: articleSearchIndex.sourceUpdatedAt,
			})
			.from(articleSearchIndex)
			.innerJoin(articles, eq(articles.id, articleSearchIndex.articleId))
			.where(
				or(
					isNull(articleSearchIndex.embeddingModel),
					ne(articleSearchIndex.embeddingModel, embedder.model),
				),
			)
			.limit(batch);
		if (pending.length === 0) return { words: stale.length, vectors: 0 };
		const vectors = await embedder.embed(
			pending.map((a) => articleText(a)),
			"passage",
		);
		const now = new Date().toISOString();
		for (const [i, article] of pending.entries()) {
			// Only if the article did not change meanwhile (else it waits for the next run).
			await db
				.update(articleSearchIndex)
				.set({
					embedding: vectorToBlob(vectors[i]),
					embeddingModel: embedder.model,
					embeddedAt: now,
				})
				.where(
					and(
						eq(articleSearchIndex.articleId, article.id),
						eq(articleSearchIndex.sourceUpdatedAt, article.sourceUpdatedAt),
					),
				);
		}
		return { words: stale.length, vectors: pending.length };
	},
};
