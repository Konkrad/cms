import { and, inArray, isNotNull, sql } from "drizzle-orm";
import type { TextSegment } from "~/contracts/search";
import { articles } from "~/core/content/schema/articles";
import { notes } from "~/core/content/schema/notes";
import { type StreamRow, stream } from "~/core/content/stream.service";
import { db } from "~/core/db/connection";
import type { ContentFilter } from "~/core/scopes/content-filter";
import { SEARCH_MIN_LENGTH } from "./limits";

/**
 * Search (#57, #149), server-only: SQLite's built-in word indexes (FTS5) of articles, notes
 * and profiles, best match first. Only published items the viewer may see in the listing of
 * the filter's scope are returned, like every other listing; profiles only through the member
 * directory's rules (`directoryService`). Needs no extra memory or service.
 */

export { SEARCH_MIN_LENGTH };
/** Matches read from an index before the visibility check (also the most counted). */
export const SEARCH_CANDIDATES = 200;

/** Marks around a matched word in highlights and snippets (FTS5 `highlight()`). */
const MARK_START = "\u0001";
const MARK_END = "\u0002";

export type { TextSegment };

/** The query as an FTS5 expression: every word, each also as a prefix ("berl" finds Berlin). */
export function ftsQuery(query: string): string | null {
	const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	if (words.length === 0) return null;
	return words.map((w) => `"${w}"*`).join(" ");
}

/** The FTS5 expression of a query long enough to search, else null. */
export function searchMatch(query: string): string | null {
	const q = query.trim();
	return q.length >= SEARCH_MIN_LENGTH ? ftsQuery(q) : null;
}

/** Text with FTS5 marks as segments. */
export function toSegments(marked: string): TextSegment[] {
	const out: TextSegment[] = [];
	const re = new RegExp(`${MARK_START}([^${MARK_END}]*)${MARK_END}`, "g");
	let at = 0;
	for (const m of marked.matchAll(re)) {
		if (m.index > at) out.push({ text: marked.slice(at, m.index) });
		if (m[1]) out.push({ text: m[1], match: true });
		at = m.index + m[0].length;
	}
	if (at < marked.length) out.push({ text: marked.slice(at) });
	return out;
}

type ContentType = "article" | "note";

const INDEX = {
	article: { fts: "articles_fts", id: "article_id", ranking: "0, 5.0, 1.0" },
	note: { fts: "notes_fts", id: "note_id", ranking: "0, 1.0" },
} as const;

/** Ids of matching items of a type, best first, before the visibility check. */
function hits(type: ContentType, match: string): string[] {
	const { fts, id, ranking } = INDEX[type];
	return db
		.all<{ id: string }>(
			sql`SELECT ${sql.raw(id)} AS id FROM ${sql.raw(fts)} WHERE ${sql.raw(fts)} MATCH ${match} ORDER BY bm25(${sql.raw(fts)}, ${sql.raw(ranking)}) LIMIT ${SEARCH_CANDIDATES}`,
		)
		.map((h) => h.id);
}

/** The matching published items of a type this listing may show, best first. */
async function visibleIds(
	type: ContentType,
	filter: ContentFilter,
	match: string,
): Promise<string[]> {
	const ids = hits(type, match);
	if (ids.length === 0) return [];
	const table = type === "article" ? articles : notes;
	const visible = new Set(
		(
			await db
				.select({ id: table.id })
				.from(table)
				.where(
					and(
						inArray(table.id, ids),
						isNotNull(table.publishedAt),
						filter.where(table),
					),
				)
		).map((r) => r.id),
	);
	return ids.filter((id) => visible.has(id));
}

export const searchService = {
	/** The best matching articles for `query` this listing may show, best first. */
	async articles(
		filter: ContentFilter,
		query: string,
		limit = 20,
	): Promise<StreamRow[]> {
		return (await this.content(filter, query, "article")).rows(limit);
	},

	/** The best matching notes for `query` this listing may show, best first. */
	async notes(
		filter: ContentFilter,
		query: string,
		limit = 20,
	): Promise<StreamRow[]> {
		return (await this.content(filter, query, "note")).rows(limit);
	},

	/**
	 * The matches of one type: how many (at most `SEARCH_CANDIDATES`) and the best of them.
	 * Nothing for a query too short.
	 */
	async content(filter: ContentFilter, query: string, type: ContentType) {
		const match = searchMatch(query);
		const ids = match ? await visibleIds(type, filter, match) : [];
		return {
			total: ids.length,
			rows: (limit: number) =>
				stream.inOrder(ids.slice(0, limit).map((id) => ({ type, id }))),
		};
	},

	/** Each item's best matching words (an article's title, a few words of a note). */
	highlights(
		type: ContentType,
		query: string,
		ids: readonly string[],
	): Map<string, TextSegment[]> {
		const match = searchMatch(query);
		if (!match || ids.length === 0) return new Map();
		const { fts, id } = INDEX[type];
		const expr =
			type === "article"
				? sql`highlight(articles_fts, 1, char(1), char(2))`
				: sql`snippet(notes_fts, 1, char(1), char(2), '…', 12)`;
		const rows = db.all<{ id: string; text: string }>(
			sql`SELECT ${sql.raw(id)} AS id, ${expr} AS text FROM ${sql.raw(fts)} WHERE ${sql.raw(fts)} MATCH ${match} AND ${sql.raw(id)} IN (${sql.join(
				ids.map((i) => sql`${i}`),
				sql`, `,
			)})`,
		);
		return new Map(rows.map((r) => [r.id, toSegments(r.text)]));
	},

	/**
	 * Matching profiles, best first, with the name highlighted (the index only holds members
	 * with a tier). The caller keeps only those the viewer may find (`directoryService`).
	 */
	people(query: string, limit = SEARCH_CANDIDATES) {
		const match = searchMatch(query);
		if (!match) return [];
		return db
			.all<{ id: string; name: string }>(
				sql`SELECT user_id AS id, highlight(people_fts, 1, char(1), char(2)) AS name FROM people_fts WHERE people_fts MATCH ${match} ORDER BY bm25(people_fts, 0, 5.0, 1.0) LIMIT ${limit}`,
			)
			.map((r) => ({ id: r.id, name: toSegments(r.name) }));
	},
};
