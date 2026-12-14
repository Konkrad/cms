import { generateCryptoKeyPair, signRequest } from "@fedify/fedify";
import {
	CryptographicKey,
	Endpoints,
	Follow,
	Person,
	Undo,
} from "@fedify/vocab";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleFederationRequest } from "~/modules/social-web/actor";
import { deliverChanges, drainQueue } from "~/modules/social-web/delivery";
import { setFederationTestOptions } from "~/modules/social-web/federation";
import { createTestUser, ensureRootScope, openDb } from "./helpers";
import { fakeRequestEvent } from "./request-event";

// Fediverse following (#7): the account as Fedify serves it, a follow from a fake remote
// server (signed like Mastodon signs), and pushing posts to the follower. The remote server is
// a stubbed `fetch`; the queue and stores are the real database tables.

const APP = "http://localhost:5173";
const ACTOR = `${APP}/social/actor/news`;
const ALICE = "https://remote.example/users/alice";
const ALICE_INBOX = `${ALICE}/inbox`;
const SHARED_INBOX = "https://remote.example/inbox";

let aliceKeys: CryptoKeyPair;
let aliceDoc: unknown;
const delivered: Array<{ url: string; body: Record<string, unknown> }> = [];
const author = createTestUser({ name: "Ada" });
const noteIds: string[] = [];

beforeAll(async () => {
	setFederationTestOptions({ allowPrivateAddress: true });
	aliceKeys = await generateCryptoKeyPair("RSASSA-PKCS1-v1_5");
	aliceDoc = await new Person({
		id: new URL(ALICE),
		preferredUsername: "alice",
		inbox: new URL(ALICE_INBOX),
		endpoints: new Endpoints({ sharedInbox: new URL(SHARED_INBOX) }),
		publicKey: new CryptographicKey({
			id: new URL(`${ALICE}#main-key`),
			owner: new URL(ALICE),
			publicKey: aliceKeys.publicKey,
		}),
	}).toJsonLd();
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			const url = request.url.split("#")[0];
			if (request.method === "POST") {
				delivered.push({ url, body: await request.json() });
				return new Response(null, { status: 202 });
			}
			if (url === ALICE)
				return new Response(JSON.stringify(aliceDoc), {
					headers: { "content-type": "application/activity+json" },
				});
			return new Response("not found", { status: 404 });
		}),
	);
	clearSocialTables();
}, 60_000);

afterAll(() => {
	vi.unstubAllGlobals();
	setFederationTestOptions(undefined);
	const db = openDb();
	for (const id of noteIds)
		db.prepare("DELETE FROM notes WHERE id = ?").run(id);
	db.prepare(
		"DELETE FROM content_tombstones WHERE item_id IN (SELECT value FROM json_each(?))",
	).run(JSON.stringify(noteIds));
	db.close();
	clearSocialTables();
	author.cleanup();
});

function clearSocialTables() {
	const db = openDb();
	for (const table of [
		"social_web_followers",
		"social_web_queue",
		"social_web_announced",
		"social_web_kv",
	])
		db.prepare(`DELETE FROM ${table}`).run();
	db.close();
}

async function request(
	path: string,
	init: {
		method?: string;
		headers?: Record<string, string>;
		body?: string;
	} = {},
	wellKnown?: string,
) {
	const { event, sent } = fakeRequestEvent(`${APP}${path}`, init);
	await handleFederationRequest(event, wellKnown);
	const response = sent()?.response;
	if (!response) throw new Error("nothing sent");
	return response;
}

/** A POST to an inbox signed with Alice's key, as her server would send it. */
async function deliverFromAlice(path: string, activity: unknown) {
	const body = JSON.stringify(activity);
	const signed = await signRequest(
		new Request(`${APP}${path}`, {
			method: "POST",
			headers: {
				"content-type": "application/activity+json",
				accept: "application/activity+json",
			},
			body,
		}),
		aliceKeys.privateKey,
		new URL(`${ALICE}#main-key`),
	);
	const headers: Record<string, string> = {};
	signed.headers.forEach((value, key) => {
		headers[key] = value;
	});
	return request(path, { method: "POST", headers, body });
}

function followers(): Array<{
	actor_id: string;
	inbox: string;
	shared_inbox: string;
}> {
	const db = openDb();
	const rows = db.prepare("SELECT * FROM social_web_followers").all();
	db.close();
	return rows as never;
}

function insertPublicNote(body: string): string {
	const id = crypto.randomUUID();
	const now = new Date(Date.now() + 1000).toISOString();
	const db = openDb();
	db.prepare(
		"INSERT INTO notes (id, scope_id, body, visibility, author_id, published_at, updated_at) VALUES (?, ?, ?, 'public', ?, ?, ?)",
	).run(id, ensureRootScope(), body, author.userId, now, now);
	db.close();
	noteIds.push(id);
	return id;
}

const follow = (n: string) =>
	new Follow({
		id: new URL(`${ALICE}#follows/${n}`),
		actor: new URL(ALICE),
		object: new URL(ACTOR),
	});

describe("the account", () => {
	it("is found by WebFinger as @news@host", async () => {
		const response = await request(
			"/api/well-known/webfinger?resource=acct:news@localhost:5173",
			{},
			"/.well-known/webfinger",
		);
		expect(response.status).toBe(200);
		const jrd = await response.json();
		expect(jrd.subject).toBe("acct:news@localhost:5173");
		expect(jrd.links).toContainEqual(
			expect.objectContaining({ rel: "self", href: ACTOR }),
		);
		const other = await request(
			"/api/well-known/webfinger?resource=acct:someone@localhost:5173",
			{},
			"/.well-known/webfinger",
		);
		expect(other.status).toBe(404);
	});

	it("is a followable Service with keys, inbox, followers and the outbox", async () => {
		const response = await request("/social/actor/news", {
			headers: { accept: "application/activity+json" },
		});
		expect(response.status).toBe(200);
		const actor = await response.json();
		expect(actor).toMatchObject({
			id: ACTOR,
			type: "Service",
			preferredUsername: "news",
			inbox: `${ACTOR}/inbox`,
			outbox: `${APP}/social/outbox`,
			followers: `${ACTOR}/followers`,
			endpoints: { sharedInbox: `${APP}/social/inbox` },
			manuallyApprovesFollowers: false,
		});
		expect(actor.publicKey.publicKeyPem).toMatch(/BEGIN PUBLIC KEY/);
		expect(JSON.stringify(actor)).not.toMatch(/PRIVATE|"d":/);

		// The keys are made once and kept.
		const again = await (
			await request("/social/actor/news", {
				headers: { accept: "application/activity+json" },
			})
		).json();
		expect(again.publicKey.publicKeyPem).toBe(actor.publicKey.publicKeyPem);
	});

	it("sends a browser to the site and knows no other account", async () => {
		const browser = await request("/social/actor/news", {
			headers: { accept: "text/html" },
		});
		expect(browser.status).toBe(303);
		expect(browser.headers.get("location")).toBe(`${APP}/`);
		const other = await request("/social/actor/someone", {
			headers: { accept: "application/activity+json" },
		});
		expect(other.status).toBe(404);
	});
});

describe("following", () => {
	it("accepts a signed follow at once and answers with an Accept", async () => {
		const response = await deliverFromAlice(
			"/social/inbox",
			await follow("1").toJsonLd(),
		);
		expect(response.status).toBe(202);
		expect(followers()).toMatchObject([
			{ actor_id: ALICE, inbox: ALICE_INBOX, shared_inbox: SHARED_INBOX },
		]);

		delivered.length = 0;
		await drainQueue();
		const accept = delivered.find((d) => d.body.type === "Accept");
		expect(accept?.url).toBe(ALICE_INBOX);
		expect(accept?.body.actor).toBe(ACTOR);

		const collection = await (
			await request("/social/actor/news/followers", {
				headers: { accept: "application/activity+json" },
			})
		).json();
		expect(collection.totalItems).toBe(1);
	});

	it("refuses an unsigned follow", async () => {
		const response = await request("/social/inbox", {
			method: "POST",
			headers: { "content-type": "application/activity+json" },
			body: JSON.stringify(await follow("x").toJsonLd()),
		});
		expect(response.status).toBe(401);
	});

	it("pushes new, edited and removed posts to the follower", async () => {
		// The first run only starts the cursor (no flood of old posts).
		await deliverChanges(new Date());
		const id = insertPublicNote("<p>Hello fediverse</p>");
		delivered.length = 0;
		expect(await deliverChanges(new Date(Date.now() + 5000))).toBeGreaterThan(
			0,
		);
		await drainQueue();
		await drainQueue();
		const create = delivered.find(
			(d) =>
				d.body.type === "Create" &&
				(d.body.object as { id?: string })?.id?.endsWith(`/note/${id}`),
		);
		// Delivered once, to the shared inbox of Alice's server.
		expect(create?.url).toBe(SHARED_INBOX);
		expect(create?.body.actor).toBe(ACTOR);
		expect((create?.body.object as { content: string }).content).toContain(
			"Hello fediverse",
		);

		const db = openDb();
		const later = new Date(Date.now() + 10_000).toISOString();
		db.prepare("UPDATE notes SET body = ?, updated_at = ? WHERE id = ?").run(
			"<p>Hello again</p>",
			later,
			id,
		);
		db.close();
		delivered.length = 0;
		await deliverChanges(new Date(Date.now() + 15_000));
		await drainQueue();
		await drainQueue();
		expect(
			delivered.find(
				(d) =>
					d.body.type === "Update" &&
					(d.body.object as { id?: string })?.id?.endsWith(`/note/${id}`),
			),
		).toBeDefined();

		const db2 = openDb();
		db2
			.prepare(
				"INSERT INTO content_tombstones (ref, type, item_id, scope_id, published_at, deleted_at) VALUES (?, 'note', ?, ?, ?, ?)",
			)
			.run(
				`core:note:${id}`,
				id,
				ensureRootScope(),
				later,
				new Date(Date.now() + 20_000).toISOString(),
			);
		db2.prepare("UPDATE notes SET visibility = 'members' WHERE id = ?").run(id);
		db2.close();
		delivered.length = 0;
		await deliverChanges(new Date(Date.now() + 25_000));
		await drainQueue();
		await drainQueue();
		expect(
			delivered.find(
				(d) =>
					d.body.type === "Delete" &&
					(d.body.object as { id?: string })?.id?.endsWith(`/note/${id}`),
			),
		).toBeDefined();
	});

	it("stops when the follower takes the follow back", async () => {
		await deliverFromAlice(
			"/social/actor/news/inbox",
			await new Undo({
				id: new URL(`${ALICE}#undo/1`),
				actor: new URL(ALICE),
				object: follow("1"),
			}).toJsonLd(),
		);
		expect(followers()).toEqual([]);
	});
});
