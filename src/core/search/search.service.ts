import { and, inArray, isNotNull, sql } from "drizzle-orm";
import { articles } from "~/core/content/schema/articles";
import { type StreamRow, stream } from "~/core/content/stream.service";
import { db } from "~/core/db/connection";
import type { ContentFilter } from "~/core/scopes/content-filter";

/**
 * Article search (#57), server-only: SQLite's built-in word index (FTS5), best match first.
 * Only published articles the viewer may see in the listing of the filter's scope are
 * returned, like every other listing. Needs no extra memory or service.
 */

/** Shorter queries find nothing. */
export const SEARCH_MIN_LENGTH = 2;
/** Matches read from the index before the visibility check. */
const CANDIDATES = 200;

/** The query as an FTS5 expression: every word, each also as a prefix ("berl" finds Berlin). */
export function ftsQuery(query: string): string | null {
	const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	if (words.length === 0) return null;
	return words.map((w) => `"${w}"*`).join(" ");
}

export const searchService = {
	/** The best matching articles for `query` this listing may show, best first. */
	async articles(
		filter: ContentFilter,
		query: string,
		limit = 20,
	): Promise<StreamRow[]> {
		const q = query.trim();
		const match = q.length >= SEARCH_MIN_LENGTH ? ftsQuery(q) : null;
		if (!match) return [];
		// Title words count five times as much as body words.
		const hits = db.all<{ id: string }>(
			sql`SELECT article_id AS id FROM articles_fts WHERE articles_fts MATCH ${match} ORDER BY bm25(articles_fts, 0, 5.0, 1.0) LIMIT ${CANDIDATES}`,
		);
		if (hits.length === 0) return [];
		const visible = new Set(
			(
				await db
					.select({ id: articles.id })
					.from(articles)
					.where(
						and(
							inArray(
								articles.id,
								hits.map((h) => h.id),
							),
							isNotNull(articles.publishedAt),
							filter.where(articles),
						),
					)
			).map((r) => r.id),
		);
		const ids = hits
			.map((h) => h.id)
			.filter((id) => visible.has(id))
			.slice(0, limit);
		return stream.articlesInOrder(ids);
	},
};
