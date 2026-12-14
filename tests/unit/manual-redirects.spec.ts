import { afterAll, describe, expect, it } from "vitest";
import { pagesService } from "~/core/content/pages.service";
import { scopeRef } from "~/core/refs/refs";
import {
	manualRedirectsService,
	normalizeOldAddress,
	parseRedirectImport,
	requestKeys,
} from "~/core/router/manual-redirects.service";
import { scopesService } from "~/core/scopes/scopes.service";
import { openDb } from "./helpers";

const tag = Date.now().toString(36);
const scopeIds: string[] = [];
const pageIds: string[] = [];

afterAll(() => {
	const db = openDb();
	for (const id of pageIds)
		db.prepare("DELETE FROM pages WHERE id = ?").run(id);
	for (const id of scopeIds)
		db.prepare("DELETE FROM scopes WHERE id = ?").run(id);
	db.prepare("DELETE FROM manual_redirects WHERE from_path LIKE ?").run(
		`%${tag}%`,
	);
	db.close();
});

describe("normalizeOldAddress", () => {
	it("keeps the path and query, drops host, hash and trailing slash", () => {
		expect(normalizeOldAddress("/blog/")).toBe("/blog");
		expect(normalizeOldAddress("https://old.example.org/a/b.html#top")).toBe(
			"/a/b.html",
		);
		expect(normalizeOldAddress("/index.php/?p=12")).toBe("/index.php?p=12");
		expect(normalizeOldAddress("/%C3%BCber-uns")).toBe("/über-uns");
	});

	it("refuses what is no address", () => {
		expect(normalizeOldAddress("")).toBeNull();
		expect(normalizeOldAddress("old-page")).toBeNull();
	});
});

describe("requestKeys", () => {
	it("tries the address with its query first, then without", () => {
		expect(requestKeys("/index.php", "?p=12")).toEqual([
			"/index.php?p=12",
			"/index.php",
		]);
		expect(requestKeys("/blog/", "")).toEqual(["/blog"]);
	});
});

describe("parseRedirectImport", () => {
	it("reads comma, semicolon and tab separated lines and skips a header", () => {
		expect(
			parseRedirectImport('old,new\n/a,/b\n\n"/c";https://x.org\n/d\t/e'),
		).toEqual([
			{ line: 2, from: "/a", to: "/b" },
			{ line: 4, from: "/c", to: "https://x.org" },
			{ line: 5, from: "/d", to: "/e" },
		]);
	});
});

describe("manualRedirectsService", () => {
	it("redirects an old address to the current URL of a scope, following renames", async () => {
		const root = await scopesService.ensureRoot();
		const scope = await scopesService.create(
			{ parentId: root.id, kind: "region", slug: `mr-${tag}`, name: "M" },
			new Set(),
		);
		scopeIds.push(scope.id);
		await manualRedirectsService.save(`/gruppen/${tag}.html`, `/mr-${tag}`);
		const [row] = (await manualRedirectsService.list(tag)).filter(
			(r) => r.fromPath === `/gruppen/${tag}.html`,
		);
		expect(row.target).toBe(`ref:${scopeRef(scope.id)}`);
		expect(
			await manualRedirectsService.resolve(`/gruppen/${tag}.html`, ""),
		).toBe(`/mr-${tag}`);

		await scopesService.changeSlug(scope.id, `mr2-${tag}`, new Set());
		expect(
			await manualRedirectsService.resolve(`/gruppen/${tag}.html`, ""),
		).toBe(`/mr2-${tag}`);
	});

	it("matches the query string when one was entered", async () => {
		await manualRedirectsService.save(
			`/q-${tag}.php?p=1`,
			"https://example.org/one",
		);
		await manualRedirectsService.save(`/q-${tag}.php`, "https://example.org/");
		expect(await manualRedirectsService.resolve(`/q-${tag}.php`, "?p=1")).toBe(
			"https://example.org/one",
		);
		expect(await manualRedirectsService.resolve(`/q-${tag}.php`, "?p=2")).toBe(
			"https://example.org/",
		);
	});

	it("refuses addresses the site uses and bad targets", async () => {
		await expect(manualRedirectsService.save("/login", "/")).rejects.toThrow();
		await expect(manualRedirectsService.save("/", "/x")).rejects.toThrow();
		await expect(
			manualRedirectsService.save(`/x-${tag}`, "javascript:alert(1)"),
		).rejects.toThrow();
	});

	it("imports all lines or none", async () => {
		const bad = await manualRedirectsService.importText(
			`/i1-${tag},/a\n/login,/b`,
		);
		expect(bad.imported).toBe(0);
		expect(bad.problems.map((p) => p.line)).toEqual([2]);
		expect(await manualRedirectsService.resolve(`/i1-${tag}`, "")).toBeNull();

		const good = await manualRedirectsService.importText(
			`/i1-${tag},/a\n/i2-${tag};/b`,
		);
		expect(good.imported).toBe(2);
		expect(await manualRedirectsService.resolve(`/i2-${tag}`, "")).toBe("/b");
	});

	it("stops redirecting when a page is created at the old address", async () => {
		await manualRedirectsService.save(`/team-${tag}`, "/elsewhere");
		const root = await scopesService.ensureRoot();
		const page = await pagesService.create(
			{ scopeId: root.id, slug: `team-${tag}`, title: "Team" },
			[],
		);
		pageIds.push(page.id);
		expect(await manualRedirectsService.resolve(`/team-${tag}`, "")).toBeNull();
	});
});
