import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { moduleSettings } from "~/core";
import { MATRIX_ID_PATTERN } from "~/modules/matrix/requirements";
import { syncMatrix } from "~/modules/matrix/sync";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

/** A tiny in-memory homeserver behind `fetch`. */
function fakeHomeserver() {
	const rooms = new Map<
		string,
		{
			name: string;
			space: boolean;
			state: Map<string, unknown>;
			members: Set<string>;
		}
	>();
	const known = (user: string) => !user.startsWith("@nobody");
	let next = 0;
	const json = (status: number, body: unknown) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { "Content-Type": "application/json" },
		});
	const fetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		expect(new Headers(init?.headers).get("Authorization")).toBe(
			"Bearer bot-token",
		);
		const path = decodeURIComponent(
			url.pathname.replace("/_matrix/client/v3", ""),
		);
		const body = init?.body ? JSON.parse(String(init.body)) : {};
		if (path === "/account/whoami")
			return json(200, { user_id: "@bot:chat.test" });
		if (path === "/createRoom") {
			const id = `!room${++next}:chat.test`;
			const state = new Map<string, unknown>();
			for (const s of body.initial_state ?? [])
				state.set(`${s.type}/${s.state_key}`, s.content);
			rooms.set(id, {
				name: body.name,
				space: body.creation_content?.type === "m.space",
				state,
				members: new Set(),
			});
			return json(200, { room_id: id });
		}
		const m = path.match(/^\/rooms\/([^/]+)\/(.+)$/);
		const room = m && rooms.get(m[1]);
		if (!m || !room) return json(404, { errcode: "M_NOT_FOUND" });
		const [, , rest] = m;
		if (rest.startsWith("state/m.room.name")) {
			room.name = body.name;
			return json(200, { event_id: "$e" });
		}
		if (rest.startsWith("state/")) {
			room.state.set(rest.slice("state/".length), body);
			return json(200, { event_id: "$e" });
		}
		if (rest === "invite") {
			if (!known(body.user_id))
				return json(404, { errcode: "M_NOT_FOUND", error: "Unknown user" });
			if (room.members.has(body.user_id))
				return json(403, {
					errcode: "M_FORBIDDEN",
					error: `${body.user_id} is already in the room.`,
				});
			room.members.add(body.user_id);
			return json(200, {});
		}
		if (rest === "kick") {
			if (!room.members.delete(body.user_id))
				return json(403, { errcode: "M_FORBIDDEN", error: "Not in room" });
			return json(200, {});
		}
		return json(400, { errcode: "M_UNRECOGNIZED" });
	});
	return { rooms, fetch };
}

const tag = crypto.randomUUID().slice(0, 8);
const kind = `mx${tag}`;
const settings = moduleSettings("matrix");
const original = { ...settings };
const cleanups: Array<() => void> = [];
let chapterId = "";
let groupId = "";
const users: Record<string, string> = {};

function setMatrixId(userId: string, matrixId: string) {
	const db = openDb();
	db.prepare(
		`INSERT INTO user_requirements (user_id, requirement_id, version, completed_at, value)
		 VALUES (?, 'matrix.account', 1, ?, ?)
		 ON CONFLICT (user_id, requirement_id) DO UPDATE SET value = excluded.value`,
	).run(userId, new Date().toISOString(), JSON.stringify({ matrixId }));
	db.close();
}

function join(userId: string, scopeId: string) {
	const db = openDb();
	db.prepare(
		"INSERT INTO scope_memberships (user_id, scope_id) VALUES (?, ?)",
	).run(userId, scopeId);
	db.close();
}

beforeAll(() => {
	Object.assign(settings, {
		homeserverUrl: "https://chat.test",
		accessToken: "bot-token",
		roomKinds: [kind],
		spaceName: "Test space",
	});
	const root = ensureRootScope();
	const db = openDb();
	// Rooms another test run left for the root (the space) would be reused; start clean.
	db.prepare("DELETE FROM matrix_rooms WHERE scope_id = ?").run(root);
	db.prepare("DELETE FROM matrix_invites WHERE scope_id = ?").run(root);
	chapterId = crypto.randomUUID();
	groupId = crypto.randomUUID();
	db.prepare(
		"INSERT INTO scopes (id, parent_id, kind, slug, name, path) VALUES (?, ?, ?, ?, 'Chapter', ?)",
	).run(chapterId, root, kind, `c${tag}`, `/c${tag}/`);
	db.prepare(
		"INSERT INTO scopes (id, parent_id, kind, slug, name, path) VALUES (?, ?, 'group', 'g', 'Group', ?)",
	).run(groupId, chapterId, `/c${tag}/g/`);
	db.close();
	for (const name of ["anna", "ben", "cleo", "dan"]) {
		const user = createTestUser();
		users[name] = user.userId;
		cleanups.push(user.cleanup);
	}
	join(users.anna, chapterId);
	join(users.ben, groupId); // a member of a group below the chapter
	join(users.cleo, chapterId); // no Matrix ID
	join(users.dan, chapterId);
	setMatrixId(users.anna, "@anna:matrix.org");
	setMatrixId(users.ben, "@ben:chat.test");
	setMatrixId(users.dan, "@nobody:chat.test"); // unknown to the server
});

afterAll(() => {
	Object.assign(settings, original);
	vi.unstubAllGlobals();
	const db = openDb();
	const root = ensureRootScope();
	db.prepare("DELETE FROM matrix_rooms WHERE scope_id = ?").run(root);
	db.prepare("DELETE FROM matrix_invites WHERE scope_id = ?").run(root);
	db.prepare("DELETE FROM scopes WHERE id IN (?, ?)").run(groupId, chapterId);
	db.close();
	for (const cleanup of cleanups) cleanup();
});

describe("matrix sync", () => {
	it("does nothing without a homeserver", async () => {
		Object.assign(settings, { homeserverUrl: "" });
		const server = fakeHomeserver();
		vi.stubGlobal("fetch", server.fetch);
		expect(await syncMatrix()).toBeNull();
		expect(server.fetch).not.toHaveBeenCalled();
		Object.assign(settings, { homeserverUrl: "https://chat.test" });
	});

	it("creates the space and the chapter room, invites members with a Matrix ID, then keeps them in line", async () => {
		const server = fakeHomeserver();
		vi.stubGlobal("fetch", server.fetch);

		const first = await syncMatrix();
		expect(first).toMatchObject({ created: 2, invited: 4, refused: 2 });
		const [[spaceId, space], [roomId, room]] = [...server.rooms];
		expect(space).toMatchObject({ name: "Test space", space: true });
		expect(room).toMatchObject({ name: "Chapter", space: false });
		expect(room.state.get(`m.space.parent/${spaceId}`)).toEqual({
			via: ["chat.test"],
			canonical: true,
		});
		expect(space.state.get(`m.space.child/${roomId}`)).toEqual({
			via: ["chat.test"],
		});
		expect([...room.members].sort()).toEqual([
			"@anna:matrix.org",
			"@ben:chat.test",
		]);
		expect([...space.members].sort()).toEqual([
			"@anna:matrix.org",
			"@ben:chat.test",
		]);

		// Nothing changed: no new rooms, no invites (the unknown user is tried again).
		expect(await syncMatrix()).toMatchObject({
			created: 0,
			renamed: 0,
			invited: 0,
			removed: 0,
		});

		// Anna leaves, Ben changes his ID, the chapter is renamed.
		const db = openDb();
		db.prepare(
			"DELETE FROM scope_memberships WHERE user_id = ? AND scope_id = ?",
		).run(users.anna, chapterId);
		db.prepare("UPDATE scopes SET name = 'Renamed' WHERE id = ?").run(
			chapterId,
		);
		db.close();
		setMatrixId(users.ben, "@benjamin:chat.test");

		expect(await syncMatrix()).toMatchObject({ created: 0, renamed: 1 });
		expect(room.name).toBe("Renamed");
		expect([...room.members]).toEqual(["@benjamin:chat.test"]);
		expect([...space.members]).toEqual(["@benjamin:chat.test"]);
	});
});

describe("matrix ID", () => {
	it("accepts user IDs and refuses other text", () => {
		expect(MATRIX_ID_PATTERN.test("@name:matrix.org")).toBe(true);
		expect(MATRIX_ID_PATTERN.test("@a.b_c:chat.example.org:8448")).toBe(true);
		expect(MATRIX_ID_PATTERN.test("name:matrix.org")).toBe(false);
		expect(MATRIX_ID_PATTERN.test("@name")).toBe(false);
		expect(MATRIX_ID_PATTERN.test("https://matrix.to/#/@a:b.c")).toBe(false);
	});
});
