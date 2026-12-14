import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getSiteInfo, moduleSettings } from "~/core";
import { DOCUMENT, PUBLICATION, syncAtproto } from "~/modules/atproto/sync";
import { nextTid, TID_PATTERN } from "~/modules/atproto/tid";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

const DID = "did:plc:testsite";

/** A tiny PDS behind `fetch`: sessions and the repo of one account. */
function fakePds() {
	const repo = new Map<string, Record<string, unknown>>();
	let sessions = 0;
	const json = (status: number, body: unknown) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		});
	const fetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		const body = JSON.parse(String(init?.body ?? "{}"));
		const method = url.pathname.replace("/xrpc/", "");
		if (method === "com.atproto.server.createSession") {
			if (body.password !== "app-pass")
				return json(401, { error: "AuthenticationRequired" });
			sessions++;
			return json(200, { did: DID, accessJwt: "jwt", handle: body.identifier });
		}
		if (new Headers(init?.headers).get("Authorization") !== "Bearer jwt")
			return json(401, { error: "AuthenticationRequired" });
		expect(body.repo).toBe(DID);
		const key = `${body.collection}/${body.rkey}`;
		if (method === "com.atproto.repo.putRecord") {
			repo.set(key, body.record);
			return json(200, { uri: `at://${DID}/${key}`, cid: "cid" });
		}
		if (method === "com.atproto.repo.deleteRecord") {
			repo.delete(key);
			return json(200, {});
		}
		return json(400, { error: "MethodNotImplemented" });
	});
	return { repo, fetch, sessions: () => sessions };
}

const settings = moduleSettings("atproto");
const original = { ...settings };
const cleanups: Array<() => void> = [];
const tag = crypto.randomUUID().slice(0, 8);
const articleId = crypto.randomUUID();
const hiddenId = crypto.randomUUID();

function sql(statement: string, ...params: unknown[]) {
	const db = openDb();
	db.prepare(statement).run(...params);
	db.close();
}

beforeAll(() => {
	Object.assign(settings, {
		pdsUrl: "https://pds.test",
		identifier: "news.example.org",
		appPassword: "app-pass",
		description: "Our news",
	});
	sql("DELETE FROM atproto_records");
	const author = createTestUser();
	cleanups.push(author.cleanup);
	const root = ensureRootScope();
	const insert =
		"INSERT INTO articles (id, title, body, author_id, scope_id, visibility, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
	sql(
		insert,
		articleId,
		`Hello ${tag}`,
		"<p>First paragraph.</p><p>Second.</p>",
		author.userId,
		root,
		"public",
		"2999-01-01T00:00:00.000Z",
		"2999-01-01T00:00:00.000Z",
	);
	sql(
		insert,
		hiddenId,
		`Members ${tag}`,
		"<p>members</p>",
		author.userId,
		root,
		"members",
		"2999-01-01T00:00:00.000Z",
		"2999-01-01T00:00:00.000Z",
	);
});

afterAll(() => {
	Object.assign(settings, original);
	vi.unstubAllGlobals();
	sql("DELETE FROM atproto_records");
	sql(
		"DELETE FROM content_tombstones WHERE item_id IN (?, ?)",
		articleId,
		hiddenId,
	);
	sql("DELETE FROM articles WHERE id IN (?, ?)", articleId, hiddenId);
	for (const cleanup of cleanups) cleanup();
});

const recordOf = (itemId: string) => {
	const db = openDb();
	const row = db
		.prepare("SELECT * FROM atproto_records WHERE item_id = ?")
		.get(itemId) as { rkey: string; uri: string } | undefined;
	db.close();
	return row;
};

describe("atproto publishing", () => {
	it("does nothing without an account", async () => {
		Object.assign(settings, { appPassword: "" });
		const pds = fakePds();
		vi.stubGlobal("fetch", pds.fetch);
		expect(await syncAtproto()).toBeNull();
		expect(pds.fetch).not.toHaveBeenCalled();
		Object.assign(settings, { appPassword: "app-pass" });
	});

	it("publishes the site and its public articles, updates and removes them", async () => {
		const pds = fakePds();
		vi.stubGlobal("fetch", pds.fetch);

		const first = await syncAtproto();
		expect(first?.published).toBeGreaterThanOrEqual(1);
		const site = recordOf("site");
		expect(site?.uri).toMatch(new RegExp(`^at://${DID}/${PUBLICATION}/`));
		expect(pds.repo.get(`${PUBLICATION}/${site?.rkey}`)).toEqual({
			$type: PUBLICATION,
			url: getSiteInfo().url.replace(/\/+$/, ""),
			name: getSiteInfo().name,
			description: "Our news",
			preferences: { showInDiscover: true },
		});

		const doc = recordOf(articleId);
		expect(doc?.rkey).toMatch(TID_PATTERN);
		const record = pds.repo.get(`${DOCUMENT}/${doc?.rkey}`);
		expect(record).toMatchObject({
			$type: DOCUMENT,
			site: site?.uri,
			title: `Hello ${tag}`,
			publishedAt: "2999-01-01T00:00:00.000Z",
			path: `/articles/${articleId}`,
		});
		expect(record?.textContent).toContain("First paragraph.");
		// Members-only articles stay on the site.
		expect(recordOf(hiddenId)).toBeUndefined();

		// Nothing changed: no sign-in at all.
		const sessions = pds.sessions();
		expect(await syncAtproto()).toEqual({
			published: 0,
			updated: 0,
			deleted: 0,
		});
		expect(pds.sessions()).toBe(sessions);

		// An edit updates the same record.
		sql(
			"UPDATE articles SET title = ?, updated_at = ? WHERE id = ?",
			`Edited ${tag}`,
			"2999-01-02T00:00:00.000Z",
			articleId,
		);
		expect((await syncAtproto())?.updated).toBeGreaterThanOrEqual(1);
		expect(recordOf(articleId)?.rkey).toBe(doc?.rkey);
		expect(pds.repo.get(`${DOCUMENT}/${doc?.rkey}`)?.title).toBe(
			`Edited ${tag}`,
		);

		// Made members-only: removed from the account.
		sql("UPDATE articles SET visibility = 'members' WHERE id = ?", articleId);
		expect((await syncAtproto())?.deleted).toBeGreaterThanOrEqual(1);
		expect(pds.repo.has(`${DOCUMENT}/${doc?.rkey}`)).toBe(false);
		expect(recordOf(articleId)).toBeUndefined();
	});
});

describe("TID record keys", () => {
	it("are valid and increase", () => {
		const a = nextTid();
		const b = nextTid();
		expect(a).toMatch(TID_PATTERN);
		expect(b > a).toBe(true);
	});
});
