/**
 * One search over articles, notes and profiles (#149): notes and profiles are in the word
 * index; only members with a tier are indexed (name and values marked for members), found
 * only by members with a tier; suggestions mark the matching words.
 */
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { directoryService } from "~/core/directory/directory.service";
import { formResultsService } from "~/core/forms/form-results.service";
import { formsService } from "~/core/forms/forms.service";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import { scopeContentFilter } from "~/core/scopes/content-filter";
import { scopesService } from "~/core/scopes/scopes.service";
import {
	searchMatch,
	searchService,
	toSegments,
} from "~/core/search/search.service";
import { searchIndexService } from "~/core/search/search-index.service";
import { searchSuggestions } from "~/core/search/search-suggestions";
import { usersService } from "~/core/users/users.service";
import { createTestMembership, createTestUser, openDb } from "./helpers";

const tag = Date.now().toString(36);
const UNI = `Quorvex${tag}`;
const SECRET = `Hushword${tag}`;
const NOTE_WORD = `Plimsoll${tag}`;

const schema = {
	pages: [
		{
			elements: [
				{
					type: "dropdown",
					name: "university",
					title: "University",
					searchKey: `uni_${tag}`,
					searchVisibility: "members",
					searchFacet: "Universities",
					choices: [{ value: "q", text: `${UNI} University` }],
				},
				{
					type: "dropdown",
					name: "source",
					title: "Source",
					searchKey: `src_${tag}`,
					choices: [{ value: "s", text: SECRET }],
				},
			],
		},
	],
};

const cleanups: Array<() => void> = [];
const people: Record<string, string> = {};
const noteIds: string[] = [];
let rootId: string;
let formId: string;

async function person(
	name: string,
	tier: "associated" | "full" | null,
): Promise<string> {
	const user = createTestUser({ name, familyName: `Srch${tag}` });
	cleanups.push(user.cleanup);
	if (tier) cleanups.push(createTestMembership(user.userId, tier).cleanup);
	await formResultsService.saveOwn({
		formId,
		userId: user.userId,
		answers: { university: "q", source: "s" },
	});
	people[name] = user.userId;
	return user.userId;
}

function note(body: string, visibility = "public"): string {
	const id = crypto.randomUUID();
	const db = openDb();
	db.prepare(
		"INSERT INTO notes (id, body, author_id, scope_id, visibility, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
	).run(
		id,
		body,
		people.Anna,
		rootId,
		visibility,
		new Date().toISOString(),
		new Date().toISOString(),
	);
	db.close();
	noteIds.push(id);
	return id;
}

const found = (query: string) => searchService.people(query).map((p) => p.id);

beforeAll(async () => {
	rootId = (await scopesService.ensureRoot()).id;
	formId = (
		await formsService.create({
			scopeId: rootId,
			title: "Search onboarding",
			slug: "search-onboarding",
			schema,
			purpose: ONBOARDING_PURPOSE,
			createdBy: null,
		})
	).id;
	await person("Anna", "full");
	await person("Bert", null);
	note(`<p>Met at the ${NOTE_WORD} meetup.</p>`);
	note(`<p>${NOTE_WORD} for members.</p>`, "members");
	await searchIndexService.indexPending();
});

afterAll(() => {
	const db = openDb();
	for (const id of noteIds) {
		db.prepare("DELETE FROM notes_fts WHERE note_id = ?").run(id);
		db.prepare("DELETE FROM notes WHERE id = ?").run(id);
	}
	db.close();
	for (const c of cleanups.reverse()) c();
});

describe("profiles in the word index", () => {
	it("holds members with a tier by name and values marked for members only", () => {
		expect(found(UNI.slice(0, -2))).toEqual([people.Anna]);
		expect(found(`anna srch${tag}`)).toEqual([people.Anna]);
		// Values marked for managers are not searchable.
		expect(found(SECRET)).toEqual([]);
		// No tier: not in the index at all.
		expect(found(`bert srch${tag}`)).toEqual([]);
	});

	it("follows name changes and membership", async () => {
		await usersService.update(people.Anna, { name: `Annika${tag}` });
		expect(found(`annika${tag}`)).toEqual([people.Anna]);
		const tier = createTestMembership(people.Bert, "associated");
		cleanups.push(tier.cleanup);
		await searchIndexService.indexPending();
		expect(found(`bert srch${tag}`)).toEqual([people.Bert]);
		// An ended membership counts as none.
		const db = openDb();
		db.prepare("UPDATE user_memberships SET expires_at = ? WHERE id = ?").run(
			"2020-01-01",
			tier.membershipId,
		);
		db.close();
		await searchIndexService.indexPending();
		expect(found(`bert srch${tag}`)).toEqual([]);
		tier.cleanup();
	});

	it("is one more criterion of the member directory", async () => {
		const result = await directoryService.search(
			{ level: "members" },
			{ values: {}, extra: {}, page: 1, match: searchMatch(UNI) },
		);
		expect(result.people.map((p) => p.id)).toEqual([people.Anna]);
	});
});

describe("notes in the word index", () => {
	it("finds published notes the viewer may see", async () => {
		// Members-only items are for the scope's members.
		await scopesService.join(people.Anna, rootId);
		const guest = await searchService.notes(
			await scopeContentFilter(null, rootId),
			NOTE_WORD,
		);
		expect(guest.map((r) => r.id)).toEqual([noteIds[0]]);
		const member = await searchService.notes(
			await scopeContentFilter({ id: people.Anna }, rootId),
			NOTE_WORD,
		);
		expect(member.map((r) => r.id).sort()).toEqual([...noteIds].sort());
	});
});

describe("suggestions", () => {
	it("mark matching words, and show people only to members with a tier", async () => {
		const member = await searchSuggestions({ id: people.Anna }, UNI);
		expect(member.people.map((p) => p.id)).toEqual([people.Anna]);
		expect(member.allUrl).toBe(`/search?q=${UNI}`);

		const byName = await searchSuggestions({ id: people.Anna }, `annika${tag}`);
		expect(byName.people[0].name).toContainEqual({
			text: `Annika${tag}`,
			match: true,
		});

		const notes = await searchSuggestions(null, NOTE_WORD);
		expect(notes.people).toEqual([]);
		expect(notes.items).toHaveLength(1);
		expect(notes.items[0].type).toBe("note");
		expect(notes.items[0].text).toContainEqual({
			text: NOTE_WORD,
			match: true,
		});

		// A person without a tier finds no people either.
		expect((await searchSuggestions({ id: people.Bert }, UNI)).people).toEqual(
			[],
		);
	});

	it("offer types and facets, and list a facet's values", async () => {
		const opened = await searchSuggestions({ id: people.Anna }, "");
		expect(opened.types).toEqual(["people", "articles", "notes"]);
		expect(opened.facets).toContainEqual({
			param: `v.uni_${tag}`,
			title: "Universities",
		});
		// Values marked for managers are no facet for members.
		expect(opened.facets.map((f) => f.param)).not.toContain(`v.src_${tag}`);
		expect((await searchSuggestions(null, "")).facets).toEqual([]);
		expect((await searchSuggestions(null, "")).types).toEqual([
			"articles",
			"notes",
		]);

		const values = await searchSuggestions(
			{ id: people.Anna },
			UNI.slice(0, 5),
			{ facet: `v.uni_${tag}` },
		);
		expect(values.values).toEqual([
			{
				label: `${UNI} University`,
				count: 1,
				url: `/search?type=people&v.uni_${tag}=q`,
			},
		]);
		expect(
			(
				await searchSuggestions({ id: people.Anna }, "zzz", {
					facet: `v.uni_${tag}`,
				})
			).values,
		).toEqual([]);

		// One type only.
		const onlyNotes = await searchSuggestions({ id: people.Anna }, UNI, {
			type: "notes",
		});
		expect(onlyNotes.people).toEqual([]);
		expect(onlyNotes.allUrl).toBe(`/search?q=${UNI}&type=notes`);
	});

	it("turns marked text into segments", () => {
		expect(toSegments("a \u0001b\u0002 c")).toEqual([
			{ text: "a " },
			{ text: "b", match: true },
			{ text: " c" },
		]);
	});
});
