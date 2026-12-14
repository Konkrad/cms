import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { articlesService } from "~/core/content/articles.service";
import { itemUrl } from "~/core/registry/refs";
import { redirectsService } from "~/core/router/redirects.service";
import type { Scope } from "~/core/scopes/schema/scopes";
import { scopesService } from "~/core/scopes/scopes.service";
import { createTestUser, grantRootAdmin, openDb } from "./helpers";

const tag = Date.now().toString(36);
const ids: string[] = [];
const scopeIds: string[] = [];
let scope: Scope;
let other: Scope;
let author: { userId: string; cleanup: () => void };

async function article(scopeId: string, title: string) {
	const row = await articlesService.create({
		scopeId,
		title,
		body: "<p>Body</p>",
		visibility: "public",
		authorId: author.userId,
	});
	ids.push(row.id);
	return row;
}

beforeAll(async () => {
	const root = await scopesService.ensureRoot();
	scope = await scopesService.create(
		{ parentId: root.id, kind: "region", slug: `as-${tag}`, name: "A" },
		new Set(),
	);
	other = await scopesService.create(
		{ parentId: root.id, kind: "region", slug: `as2-${tag}`, name: "B" },
		new Set(),
	);
	scopeIds.push(scope.id, other.id);
	author = createTestUser();
	grantRootAdmin(author.userId);
});

afterAll(() => {
	const db = openDb();
	for (const id of ids) {
		db.prepare("DELETE FROM reviews WHERE ref = ?").run(`core:article:${id}`);
		db.prepare("DELETE FROM articles WHERE id = ?").run(id);
	}
	db.prepare("DELETE FROM redirects WHERE from_path LIKE ?").run(`%${tag}%`);
	for (const id of scopeIds)
		db.prepare("DELETE FROM scopes WHERE id = ?").run(id);
	db.close();
	author.cleanup();
});

describe("article slugs", () => {
	it("are made from the title, unique per scope", async () => {
		const a = await article(scope.id, "Summer Party 2026!");
		const b = await article(scope.id, "Summer Party 2026");
		const c = await article(other.id, "Summer Party 2026");
		expect(a.slug).toBe("summer-party-2026");
		expect(b.slug).toBe("summer-party-2026-2");
		expect(c.slug).toBe("summer-party-2026");
		expect(await itemUrl("core:article", a)).toBe(
			`/as-${tag}/articles/summer-party-2026`,
		);
	});

	it("are found by slug in the scope, by id, or by a unique slug elsewhere", async () => {
		const a = await article(scope.id, `Unique ${tag}`);
		expect(await articlesService.findByParam(scope.id, a.slug!)).toBe(a.id);
		expect(await articlesService.findByParam(other.id, a.id)).toBe(a.id);
		expect(await articlesService.findByParam(other.id, a.slug!)).toBe(a.id);
		expect(
			await articlesService.findByParam(scope.id, "nothing-here"),
		).toBeNull();
	});

	it("follow the title and leave a redirect from the old address", async () => {
		const a = await article(scope.id, `Old title ${tag}`);
		const updated = await articlesService.update(
			a.id,
			{ title: `New title ${tag}` },
			author.userId,
		);
		expect(updated?.slug).toBe(`new-title-${tag}`);
		expect(
			await redirectsService.resolve(`/as-${tag}/articles/old-title-${tag}`),
		).toBe(`/as-${tag}/articles/new-title-${tag}`);

		// The same title again keeps the address.
		const same = await articlesService.update(
			a.id,
			{ title: `New title ${tag}`, body: "<p>Changed</p>" },
			author.userId,
		);
		expect(same?.slug).toBe(`new-title-${tag}`);

		// A new article taking the old address ends the redirect.
		const b = await article(scope.id, `Old title ${tag}`);
		expect(b.slug).toBe(`old-title-${tag}`);
		expect(
			await redirectsService.resolve(`/as-${tag}/articles/old-title-${tag}`),
		).toBeNull();
	});

	it("keep the id address for articles from before slugs until their title is saved", async () => {
		const a = await article(scope.id, `Legacy ${tag}`);
		const db = openDb();
		db.prepare("UPDATE articles SET slug = NULL WHERE id = ?").run(a.id);
		db.close();
		expect(await itemUrl("core:article", { ...a, slug: null })).toBe(
			`/as-${tag}/articles/${a.id}`,
		);
		const saved = await articlesService.update(
			a.id,
			{ title: `Legacy ${tag}` },
			author.userId,
		);
		expect(saved?.slug).toBe(`legacy-${tag}`);
		expect(await redirectsService.resolve(`/as-${tag}/articles/${a.id}`)).toBe(
			`/as-${tag}/articles/legacy-${tag}`,
		);
	});
});
