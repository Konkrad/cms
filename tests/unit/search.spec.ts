import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { articlesService } from "~/core/content/articles.service";
import { scopeContentFilter } from "~/core/scopes/content-filter";
import { type Embedder, setEmbedder } from "~/core/search/embeddings";
import {
	ftsQuery,
	fuseRanks,
	searchService,
} from "~/core/search/search.service";
import { searchIndexService } from "~/core/search/search-index.service";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

/**
 * A fake model: one dimension per topic, found by words in either language, so a German query
 * finds an English article "by meaning" while its words do not match.
 */
const TOPICS = [
	// Texts about none of the topics below.
	[],
	["hackathon", "programmierwettbewerb", "coding"],
	["pie", "kuchen", "baking", "backen"],
	["election", "wahl", "vorstand", "board"],
];
const fakeEmbedder: Embedder = {
	model: "fake-topics",
	async embed(texts) {
		return texts.map((text) => {
			const lower = text.toLowerCase();
			const v = Float32Array.from(
				TOPICS.map((words) => (words.some((w) => lower.includes(w)) ? 1 : 0)),
			);
			// About nothing known: a direction of its own, far from every topic.
			if (v.every((x) => x === 0)) v[0] = 1;
			const norm = Math.hypot(...v);
			return v.map((x) => x / norm);
		});
	},
};

let author: string;
let rootId: string;
const ids: string[] = [];
const cleanups: Array<() => void> = [];

function article(
	title: string,
	body: string,
	opts: { visibility?: string; published?: boolean } = {},
): string {
	const id = crypto.randomUUID();
	const db = openDb();
	db.prepare(
		"INSERT INTO articles (id, title, body, author_id, scope_id, visibility, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
	).run(
		id,
		title,
		body,
		author,
		rootId,
		opts.visibility ?? "public",
		opts.published === false ? null : new Date().toISOString(),
		new Date().toISOString(),
	);
	db.close();
	ids.push(id);
	return id;
}

const titles = async (query: string, viewer: { id: string } | null = null) =>
	(
		await searchService.articles(
			await scopeContentFilter(viewer, rootId),
			query,
		)
	)
		.map((r) => (r.type === "article" ? r.title : ""))
		.filter((t) => t.startsWith("S:"));

beforeAll(async () => {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	author = u.userId;
	rootId = ensureRootScope();
	setEmbedder(fakeEmbedder);
	article(
		"S: Coding marathon in Berlin",
		"<p>Teams build apps over a <strong>weekend</strong>.</p>",
	);
	article("S: Grandma's apple pie", "<p>With cinnamon.</p>");
	article("S: Board election results", "<p>Three new members.</p>");
	article("S: Secret hackathon plans", "<p>Members only.</p>", {
		visibility: "members",
	});
	article("S: Draft about Berlin", "<p>Not published yet.</p>", {
		published: false,
	});
	await searchIndexService.indexPending(100);
});

afterEach(() => setEmbedder(fakeEmbedder));

afterAll(() => {
	setEmbedder(undefined);
	const db = openDb();
	for (const id of ids) {
		db.prepare("DELETE FROM articles_fts WHERE article_id = ?").run(id);
		db.prepare("DELETE FROM articles WHERE id = ?").run(id);
	}
	db.close();
	for (const c of cleanups.reverse()) c();
});

describe("ftsQuery and fuseRanks", () => {
	it("turns a query into prefix words and ignores punctuation", () => {
		expect(ftsQuery('Berl "hack" -x')).toBe('"berl"* "hack"* "x"*');
		expect(ftsQuery("  !!  ")).toBeNull();
	});

	it("ranks ids found high in both lists first", () => {
		expect(
			fuseRanks([
				["a", "b", "c"],
				["b", "d"],
			]),
		).toEqual(["b", "a", "d", "c"]);
	});
});

describe("searchService.articles", () => {
	it("finds words and word beginnings, only in published articles the viewer may see", async () => {
		expect(await titles("berl")).toEqual(["S: Coding marathon in Berlin"]);
		expect(await titles("weekend")).toEqual(["S: Coding marathon in Berlin"]);
		// Members-only and unpublished articles stay hidden from a guest.
		expect(await titles("secret")).toEqual([]);
		expect(await titles("draft")).toEqual([]);
	});

	it("finds articles by meaning, across languages", async () => {
		expect(await titles("Programmierwettbewerb")).toEqual([
			"S: Coding marathon in Berlin",
		]);
		expect(await titles("Wahl des Vorstands")).toEqual([
			"S: Board election results",
		]);
	});

	it("uses words only without a model, and nothing for a too short query", async () => {
		setEmbedder(null);
		expect(await titles("Programmierwettbewerb")).toEqual([]);
		expect(await titles("apple")).toEqual(["S: Grandma's apple pie"]);
		expect(await titles("a")).toEqual([]);
	});
});

describe("searchIndexService", () => {
	it("re-indexes an article when it changes and forgets it when deleted", async () => {
		const id = article("S: Kuchen recipe", "<p>Old text.</p>");
		await searchIndexService.indexPending(100);
		expect(await titles("old")).toEqual(["S: Kuchen recipe"]);

		await articlesService.update(
			id,
			{ body: "<p>New text about baking.</p>" },
			author,
		);
		expect(await titles("old")).toEqual([]);
		expect(await titles("new text")).toEqual(["S: Kuchen recipe"]);
		// The vector was reset by the change and is made again by the next run.
		const db = openDb();
		const row = () =>
			db
				.prepare(
					"SELECT embedding_model AS model FROM article_search_index WHERE article_id = ?",
				)
				.get(id) as { model: string | null };
		expect(row().model).toBeNull();
		await searchIndexService.indexPending(100);
		expect(row().model).toBe("fake-topics");
		db.close();

		await articlesService.delete(id);
		expect(await titles("new text")).toEqual([]);
	});
});
