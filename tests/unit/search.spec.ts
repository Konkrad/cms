import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { articlesService } from "~/core/content/articles.service";
import { scopeContentFilter } from "~/core/scopes/content-filter";
import { ftsQuery, searchService } from "~/core/search/search.service";
import { searchIndexService } from "~/core/search/search-index.service";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

let author: string;
let rootId: string;
const ids: string[] = [];
const cleanups: Array<() => void> = [];

/** An article written straight to the DB (not indexed until the schedule runs). */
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

const titles = async (query: string) =>
	(await searchService.articles(await scopeContentFilter(null, rootId), query))
		.map((r) => (r.type === "article" ? r.title : ""))
		.filter((t) => t.startsWith("S:"));

beforeAll(async () => {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	author = u.userId;
	rootId = ensureRootScope();
	article(
		"S: Coding marathon in Berlin",
		"<p>Teams build apps over a <strong>weekend</strong>.</p>",
	);
	article("S: Grandma's apple pie", "<p>With cinnamon. Café recipe.</p>");
	article("S: Weekend notes", "<p>Nothing about apps.</p>");
	article("S: Secret plans", "<p>Members only.</p>", {
		visibility: "members",
	});
	article("S: Draft about Berlin", "<p>Not published yet.</p>", {
		published: false,
	});
	await searchIndexService.indexPending();
});

afterAll(() => {
	const db = openDb();
	for (const id of ids) {
		db.prepare("DELETE FROM articles_fts WHERE article_id = ?").run(id);
		db.prepare("DELETE FROM articles WHERE id = ?").run(id);
	}
	db.close();
	for (const c of cleanups.reverse()) c();
});

describe("ftsQuery", () => {
	it("turns a query into prefix words and ignores punctuation", () => {
		expect(ftsQuery('Berl "hack" -x')).toBe('"berl"* "hack"* "x"*');
		expect(ftsQuery("  !!  ")).toBeNull();
	});
});

describe("searchService.articles", () => {
	it("finds words and word beginnings, only in published articles the viewer may see", async () => {
		expect(await titles("berl")).toEqual(["S: Coding marathon in Berlin"]);
		// Members-only and unpublished articles stay hidden from a guest.
		expect(await titles("secret")).toEqual([]);
		expect(await titles("draft")).toEqual([]);
	});

	it("needs every word, ranks title words first and ignores accents", async () => {
		expect(await titles("weekend apps")).toEqual([
			"S: Weekend notes",
			"S: Coding marathon in Berlin",
		]);
		expect(await titles("cafe")).toEqual(["S: Grandma's apple pie"]);
		expect(await titles("a")).toEqual([]);
	});
});

describe("searchIndexService", () => {
	it("re-indexes an article when it changes and forgets it when deleted", async () => {
		const id = article("S: Kuchen recipe", "<p>Old text.</p>");
		expect(await titles("kuchen")).toEqual([]);
		expect(await searchIndexService.indexPending()).toBeGreaterThanOrEqual(1);
		expect(await titles("old")).toEqual(["S: Kuchen recipe"]);

		await articlesService.update(
			id,
			{ body: "<p>New text about baking.</p>" },
			author,
		);
		expect(await titles("old")).toEqual([]);
		expect(await titles("new text")).toEqual(["S: Kuchen recipe"]);

		await articlesService.delete(id);
		expect(await titles("new text")).toEqual([]);
	});
});
