/**
 * The member directory (#148): only members with a tier are listed, never without a
 * criterion; members filter by values marked for members, managers also by those marked for
 * managers; a chapter's directory lists its members; modules add filters (qualifications).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	type DirectoryQuery,
	type DirectoryViewer,
	directoryService,
} from "~/core/directory/directory.service";
import { parseDirectoryQuery } from "~/core/directory/directory-query";
import { formResultsService } from "~/core/forms/form-results.service";
import { formsService } from "~/core/forms/forms.service";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import type { Scope } from "~/core/scopes/schema/scopes";
import { scopesService } from "~/core/scopes/scopes.service";
import {
	createTestMembership,
	createTestQualification,
	createTestQualificationType,
	createTestUser,
	openDb,
} from "./helpers";

const tag = Date.now().toString(36);
const schema = {
	pages: [
		{
			elements: [
				{
					type: "dropdown",
					name: "programme",
					title: "Programme",
					searchKey: `programme_${tag}`,
					searchVisibility: "members",
					choices: [
						{ value: "cs", text: "Computer Science" },
						{ value: "law", text: "Law" },
					],
				},
				{
					type: "dropdown",
					name: "source",
					title: "Source",
					searchKey: `source_${tag}`,
					choices: [{ value: "friend", text: "A friend" }],
				},
			],
		},
	],
};

const cleanups: Array<() => void> = [];
let chapter: Scope;
let formId: string;
const people: Record<string, string> = {};

const query = (q: Partial<DirectoryQuery>): DirectoryQuery => ({
	values: {},
	extra: {},
	page: 1,
	...q,
});
const members: DirectoryViewer = { level: "members" };
const managers: DirectoryViewer = { level: "managers" };
const ids = async (viewer: DirectoryViewer, q: Partial<DirectoryQuery>) =>
	(await directoryService.search(viewer, query(q))).people.map((p) => p.id);

async function person(
	key: string,
	answers: Record<string, unknown>,
	tier: "associated" | "full" | null,
	familyName = `Dir${tag}`,
) {
	const user = createTestUser({ name: key, familyName });
	cleanups.push(user.cleanup);
	if (tier) cleanups.push(createTestMembership(user.userId, tier).cleanup);
	await formResultsService.saveOwn({ formId, userId: user.userId, answers });
	people[key] = user.userId;
	return user.userId;
}

beforeAll(async () => {
	const root = await scopesService.ensureRoot();
	chapter = await scopesService.create(
		{ parentId: root.id, kind: "chapter", slug: `dir-${tag}`, name: "Dir" },
		new Set(),
	);
	formId = (
		await formsService.create({
			scopeId: root.id,
			title: "Directory onboarding",
			slug: "dir-onboarding",
			schema,
			purpose: ONBOARDING_PURPOSE,
			createdBy: null,
		})
	).id;
	await person("anna", { programme: "cs", source: "friend" }, "full");
	await person("ben", { programme: "cs" }, "associated");
	await person("cleo", { programme: "law", source: "friend" }, "full");
	// Same answers, no tier: never listed.
	await person("dora", { programme: "cs", source: "friend" }, null);
	await scopesService.join(people.ben, chapter.id);
});

afterAll(() => {
	for (const c of cleanups.reverse()) c();
});

describe("member directory", () => {
	it("lists nobody without a criterion", async () => {
		expect(await directoryService.search(members, query({}))).toEqual({
			people: [],
			total: 0,
		});
	});

	it("finds only members with a tier, by values marked for members", async () => {
		const found = await ids(members, {
			values: { [`programme_${tag}`]: ["cs"] },
		});
		expect(found.sort()).toEqual([people.anna, people.ben].sort());
		expect(found).not.toContain(people.dora);
	});

	it("never lets members filter by values marked for managers", async () => {
		const filters = await directoryService.filters(members);
		const params = filters.map((f) => f.param);
		expect(params).toContain(`v.programme_${tag}`);
		expect(params).not.toContain(`v.source_${tag}`);
		// Even when asked for directly, a managers' value matches nobody for members.
		expect(
			await ids(members, { values: { [`source_${tag}`]: ["friend"] } }),
		).toEqual([]);
		// The address cannot ask for it either.
		const parsed = parseDirectoryQuery(
			new URLSearchParams(`v.source_${tag}=friend`),
			filters,
		);
		expect(parsed.values[`source_${tag}`]).toBeUndefined();
	});

	it("lets managers filter by values marked for managers", async () => {
		const params = (await directoryService.filters(managers)).map(
			(f) => f.param,
		);
		expect(params).toContain(`v.source_${tag}`);
		expect(
			(
				await ids(managers, { values: { [`source_${tag}`]: ["friend"] } })
			).sort(),
		).toEqual([people.anna, people.cleo].sort());
	});

	it("counts the options among listed members only", async () => {
		const programme = (await directoryService.filters(members)).find(
			(f) => f.param === `v.programme_${tag}`,
		);
		expect(programme?.options).toEqual([
			{ value: "cs", label: "Computer Science", count: 2 },
			{ value: "law", label: "Law", count: 1 },
		]);
	});

	it("limits a chapter's directory to its members", async () => {
		const subtree = await scopesService.subtreeIds(chapter.id);
		expect(
			await ids(
				{ level: "members", scopeIds: subtree },
				{ values: { [`programme_${tag}`]: ["cs"] } },
			),
		).toEqual([people.ben]);
	});

	it("finds by part of the name, two letters at least", async () => {
		expect(await ids(members, { name: "cl" })).toContain(people.cleo);
		expect(await ids(members, { name: "c" })).toEqual([]);
		expect(await ids(members, { name: "dora" })).toEqual([]);
	});

	it("pages the results", async () => {
		const first = await directoryService.search(
			members,
			query({ name: `dir${tag}` }),
			2,
		);
		expect(first.total).toBe(3);
		expect(first.people).toHaveLength(2);
		const second = await directoryService.search(
			members,
			query({ name: `dir${tag}`, page: 2 }),
			2,
		);
		expect(second.people).toHaveLength(1);
	});

	it("adds the qualifications filter: members only by types findable by members", async () => {
		const findable = createTestQualificationType({ label: `Findable ${tag}` });
		const hidden = createTestQualificationType({ label: `Hidden ${tag}` });
		cleanups.push(findable.cleanup, hidden.cleanup);
		const db = openDb();
		db.prepare(
			"UPDATE qualification_types SET findable_by_members = 1 WHERE id = ?",
		).run(findable.typeId);
		db.close();
		createTestQualification(people.cleo, findable.typeId, {
			status: "approved",
		});
		createTestQualification(people.anna, hidden.typeId, { status: "approved" });

		const optionsFor = async (viewer: DirectoryViewer) =>
			(await directoryService.filters(viewer))
				.find((f) => f.param === "m.qualifications.type")
				?.options.map((o) => o.value) ?? [];
		expect(await optionsFor(members)).toContain(findable.typeId);
		expect(await optionsFor(members)).not.toContain(hidden.typeId);
		expect(await optionsFor(managers)).toContain(hidden.typeId);

		expect(
			await ids(members, {
				extra: { "qualifications.type": [findable.typeId] },
			}),
		).toEqual([people.cleo]);
		expect(
			await ids(members, { extra: { "qualifications.type": [hidden.typeId] } }),
		).toEqual([]);
		expect(
			await ids(managers, {
				extra: { "qualifications.type": [hidden.typeId] },
			}),
		).toEqual([people.anna]);
	});
});
