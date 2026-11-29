import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { articles } from "~/core/content/schema/articles";
import { type StreamRow, stream } from "~/core/content/stream.service";
import { db } from "~/core/db/connection";
import type { ContentFilter } from "~/core/scopes/content-filter";
import { env } from "~/env";
import { getEmbedder, vectorToBlob } from "./embeddings";
import { articleSearchIndex } from "./schema";

/**
 * Article search (spec: search, #57), server-only. Two lists are merged: articles that contain
 * the query's words (FTS5, best match first) and articles whose meaning is closest to the query
 * (vectors, `embeddings.ts`; also across languages). Only published articles the viewer may see
 * in the listing of the filter's scope are returned, like every other listing.
 */

/** Shorter queries find nothing. */
export const SEARCH_MIN_LENGTH = 2;
/** Candidates taken from each list before merging. */
const CANDIDATES = 50;
/** Reciprocal rank fusion constant: lower = the top of each list counts more. */
const RRF_K = 60;
/**
 * The nearest vectors are always "something", so a result found by meaning must be close
 * (`SEARCH_MAX_DISTANCE`) and about as close as the closest one (cosine distance).
 */
const VECTOR_MARGIN = 0.05;

/** The query as an FTS5 expression: every word, each also as a prefix ("berl" finds Berlin). */
export function ftsQuery(query: string): string | null {
	const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	if (words.length === 0) return null;
	return words.map((w) => `"${w}"*`).join(" ");
}

/** Merges ranked id lists: each list adds 1 / (k + rank) per id. */
export function fuseRanks(lists: readonly string[][]): string[] {
	const score = new Map<string, number>();
	for (const list of lists)
		for (const [rank, id] of list.entries())
			score.set(id, (score.get(id) ?? 0) + 1 / (RRF_K + rank + 1));
	return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

const visible = (filter: ContentFilter) =>
	and(isNotNull(articles.publishedAt), filter.where(articles));

async function byWords(
	filter: ContentFilter,
	query: string,
): Promise<string[]> {
	const match = ftsQuery(query);
	if (!match) return [];
	const hits = db.all<{ id: string }>(
		sql`SELECT article_id AS id FROM articles_fts WHERE articles_fts MATCH ${match} ORDER BY bm25(articles_fts, 0, 5.0, 1.0) LIMIT ${CANDIDATES * 4}`,
	);
	if (hits.length === 0) return [];
	const allowed = new Set(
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
						visible(filter),
					),
				)
		).map((r) => r.id),
	);
	return hits
		.map((h) => h.id)
		.filter((id) => allowed.has(id))
		.slice(0, CANDIDATES);
}

async function byMeaning(
	filter: ContentFilter,
	query: string,
): Promise<string[]> {
	const embedder = await getEmbedder();
	if (!embedder) return [];
	const [vector] = await embedder.embed([query], "query");
	const distance = sql<number>`vec_distance_cosine(${articleSearchIndex.embedding}, ${vectorToBlob(vector)})`;
	const rows = await db
		.select({ id: articles.id, distance })
		.from(articleSearchIndex)
		.innerJoin(articles, eq(articles.id, articleSearchIndex.articleId))
		.where(
			and(
				eq(articleSearchIndex.embeddingModel, embedder.model),
				visible(filter),
			),
		)
		.orderBy(asc(distance))
		.limit(CANDIDATES);
	const best = rows[0]?.distance ?? 0;
	const limit = Math.min(env.SEARCH_MAX_DISTANCE, best + VECTOR_MARGIN);
	return rows.filter((r) => r.distance <= limit).map((r) => r.id);
}

export const searchService = {
	/** The best matching articles for `query` this listing may show, best first. */
	async articles(
		filter: ContentFilter,
		query: string,
		limit = 20,
	): Promise<StreamRow[]> {
		const q = query.trim();
		if (q.length < SEARCH_MIN_LENGTH) return [];
		const [words, meaning] = await Promise.all([
			byWords(filter, q),
			byMeaning(filter, q),
		]);
		return stream.articlesInOrder(fuseRanks([words, meaning]).slice(0, limit));
	},
};
