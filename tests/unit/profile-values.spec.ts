/**
 * Profile values (#147): marked questions of forms with a profile purpose, extracted into a
 * cached table that profiles (and later the directory and search) read.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FormAnswerError, validateAnswers } from "~/core/forms/answers";
import { formResultsService } from "~/core/forms/form-results.service";
import { FormLockedError, formsService } from "~/core/forms/forms.service";
import {
	extractProfileValues,
	markProblems,
	withoutMarks,
} from "~/core/forms/profile-marks";
import {
	profileAccess,
	profileValuesService,
} from "~/core/forms/profile-values.service";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import type { Scope } from "~/core/scopes/schema/scopes";
import { scopesService } from "~/core/scopes/scopes.service";
import { createTestMembership, createTestUser, openDb } from "./helpers";

const schema = {
	pages: [
		{
			name: "p1",
			elements: [
				{
					type: "radiogroup",
					name: "status",
					title: "Status",
					searchKey: "status",
					searchVisibility: "members",
					choices: [
						{ value: "graduate", text: "Graduate" },
						{ value: "student", text: "Student" },
					],
				},
				{
					type: "panel",
					name: "studies",
					elements: [
						{
							type: "dropdown",
							name: "programme_science",
							title: "Programme",
							searchKey: "programme",
							searchVisibility: "members",
							choices: [{ value: "cs", text: "Computer Science" }],
						},
						{
							type: "dropdown",
							name: "programme_arts",
							title: "Programme",
							searchKey: "programme",
							searchVisibility: "members",
							choices: [{ value: "history", text: "History" }],
						},
					],
				},
				{
					type: "paneldynamic",
					name: "abroad",
					title: "Abroad",
					templateElements: [
						{
							type: "dropdown",
							name: "university",
							title: "University",
							isRequired: true,
							searchKey: "university",
							searchVisibility: "members",
							choices: [
								{ value: "kth", text: "KTH" },
								{ value: "tud", text: "TU Delft" },
							],
						},
						{
							type: "text",
							name: "year",
							title: "Year",
							inputType: "number",
							searchKey: "study_year",
							searchVisibility: "members",
						},
					],
				},
				{
					type: "radiogroup",
					name: "source",
					title: "How did you hear?",
					// Only a key: private (managers) unless said otherwise.
					searchKey: "source",
					choices: [{ value: "friend", text: "A friend" }],
					showOtherItem: true,
				},
				{ type: "text", name: "motto", title: "Motto", searchKey: "motto" },
				{ type: "text", name: "unmarked", title: "Unmarked" },
			],
		},
	],
};

const answers = {
	status: "graduate",
	programme_science: "cs",
	abroad: [
		{ university: "kth", year: 2020 },
		{ university: "tud", year: 2021 },
		{ university: "kth" },
	],
	source: "other",
	"source-Comment": "A poster",
	motto: "  Keep going  ",
	unmarked: "never",
};

describe("extracting marked values", () => {
	it("reads nested and repeating panels, shared keys, labels, free text and visibility", () => {
		const values = extractProfileValues(schema, answers);
		expect(values).toEqual([
			{
				key: "status",
				value: "graduate",
				label: "Graduate",
				question: "Status",
				visibility: "members",
			},
			{
				key: "programme",
				value: "cs",
				label: "Computer Science",
				question: "Programme",
				visibility: "members",
			},
			{
				key: "university",
				value: "kth",
				label: "KTH",
				question: "University",
				visibility: "members",
			},
			{
				key: "study_year",
				value: "2020",
				label: "2020",
				question: "Year",
				visibility: "members",
			},
			{
				key: "university",
				value: "tud",
				label: "TU Delft",
				question: "University",
				visibility: "members",
			},
			{
				key: "study_year",
				value: "2021",
				label: "2021",
				question: "Year",
				visibility: "members",
			},
			{
				key: "source",
				value: "other",
				label: "A poster",
				question: "How did you hear?",
				visibility: "managers",
			},
			{
				key: "motto",
				value: "Keep going",
				label: "Keep going",
				question: "Motto",
				visibility: "managers",
			},
		]);
	});

	it("checks the marks and compares schemas without them", () => {
		expect(markProblems(schema)).toEqual([]);
		const bad = {
			pages: [
				{
					elements: [
						{ type: "text", name: "a", searchKey: "Bad Key" },
						{
							type: "text",
							name: "b",
							searchKey: "b",
							searchVisibility: "all",
						},
						{ type: "text", name: "c", searchVisibility: "members" },
						// A facet only on a key marked for members.
						{ type: "text", name: "d", searchKey: "d", searchFacet: "D" },
					],
				},
			],
		};
		expect(markProblems(bad)).toHaveLength(4);
		expect(withoutMarks(schema)).toEqual(
			withoutMarks(
				JSON.parse(JSON.stringify(schema).replace(/members/g, "managers")),
			),
		);
	});
});

describe("repeating panels in answers", () => {
	it("validates each entry, drops empty ones and requires what the entry requires", () => {
		const clean = validateAnswers(schema, {
			abroad: [{ university: "kth", year: "2020" }, { year: "" }, {}],
		});
		expect(clean.abroad).toEqual([{ university: "kth", year: 2020 }]);
		expect(() =>
			validateAnswers(schema, { abroad: [{ year: "2020" }] }),
		).toThrow(FormAnswerError);
		expect(() =>
			validateAnswers(schema, { abroad: [{ university: "nowhere" }] }),
		).toThrow(FormAnswerError);
		// Posted forms send entries as an object of indexes.
		expect(
			validateAnswers(schema, { abroad: { 0: { university: "tud" } } }).abroad,
		).toEqual([{ university: "tud" }]);
	});
});

describe("the value table", () => {
	let root: Scope;
	let chapter: Scope;
	const cleanups: Array<() => void> = [];
	let person: string;
	let older: string;
	let newer: string;

	const rowsOf = (userId: string) => {
		const db = openDb();
		const rows = db
			.prepare(
				"SELECT key, value, label, visibility, current, form_id AS formId FROM profile_values WHERE user_id = ? ORDER BY key, value, form_id",
			)
			.all(userId);
		db.close();
		return rows as Array<{
			key: string;
			value: string;
			label: string;
			visibility: string;
			current: number;
			formId: string;
		}>;
	};

	const user = () => {
		const u = createTestUser();
		cleanups.push(u.cleanup);
		return u.userId;
	};

	beforeAll(async () => {
		root = await scopesService.ensureRoot();
		chapter = await scopesService.create(
			{
				parentId: root.id,
				name: "Values chapter",
				slug: `values-${Date.now().toString(36)}`,
				kind: "chapter",
			},
			new Set(),
		);
		person = user();
		await scopesService.join(person, chapter.id);
		// An older onboarding form (replaced since) and the active one.
		older = (
			await formsService.create({
				scopeId: root.id,
				title: "Old onboarding",
				slug: "old-onboarding",
				schema,
				purpose: ONBOARDING_PURPOSE,
				createdBy: null,
			})
		).id;
		newer = (
			await formsService.create({
				scopeId: root.id,
				title: "New onboarding",
				slug: "new-onboarding",
				schema: {
					pages: [
						{
							elements: [
								{
									type: "radiogroup",
									name: "status",
									title: "Current status",
									searchKey: "status",
									searchVisibility: "members",
									choices: [{ value: "student", text: "Student" }],
								},
							],
						},
					],
				},
				purpose: ONBOARDING_PURPOSE,
				createdBy: null,
			})
		).id;
	});

	afterAll(() => {
		for (const c of cleanups.reverse()) c();
	});

	it("writes the marked answers when a result of an onboarding form is saved", async () => {
		await formResultsService.saveOwn({
			formId: older,
			userId: person,
			answers: validateAnswers(schema, answers),
		});
		const rows = rowsOf(person);
		expect(rows.map((r) => `${r.key}=${r.value}`)).toEqual([
			"motto=Keep going",
			"programme=cs",
			"source=other",
			"status=graduate",
			"study_year=2020",
			"study_year=2021",
			"university=kth",
			"university=tud",
		]);
		expect(rows.every((r) => r.current === 1)).toBe(true);
	});

	it("replaces the person's values when they change their answers", async () => {
		await formResultsService.saveOwn({
			formId: older,
			userId: person,
			answers: validateAnswers(schema, {
				...answers,
				abroad: [{ university: "tud" }],
			}),
		});
		expect(
			rowsOf(person)
				.filter((r) => r.key === "university")
				.map((r) => r.value),
		).toEqual(["tud"]);
	});

	it("counts the most recent result per key, older forms still filling the rest", async () => {
		await new Promise((r) => setTimeout(r, 5));
		await formResultsService.saveOwn({
			formId: newer,
			userId: person,
			answers: { status: "student" },
		});
		const current = rowsOf(person).filter((r) => r.current === 1);
		expect(current.filter((r) => r.key === "status")).toMatchObject([
			{ value: "student", formId: newer },
		]);
		// Keys the newer form does not ask still come from the older one.
		expect(current.some((r) => r.key === "programme")).toBe(true);
		// The older status stays in the cache, but does not count.
		expect(
			rowsOf(person).find((r) => r.key === "status" && r.value === "graduate")
				?.current,
		).toBe(0);
	});

	it("ignores marks on surveys and on forms about an item", async () => {
		const someone = user();
		const survey = await formsService.create({
			scopeId: root.id,
			title: "Marked survey",
			slug: "marked-survey",
			schema,
			purpose: null,
			createdBy: null,
		});
		await formResultsService.create({
			formId: survey.id,
			userId: someone,
			answers: { status: "graduate" },
		});
		const proposal = await formsService.create({
			scopeId: root.id,
			title: "Marked proposal",
			slug: "marked-proposal",
			schema,
			purpose: "test.proposal",
			createdBy: null,
		});
		await formResultsService.create({
			formId: proposal.id,
			userId: someone,
			subjectRef: "events:event:x",
			answers: { status: "graduate" },
		});
		expect(rowsOf(someone)).toEqual([]);
	});

	it("rebuilds the same rows from the stored answers", async () => {
		const before = rowsOf(person);
		await profileValuesService.rebuildAll();
		expect(rowsOf(person)).toEqual(before);
		// Results written another way are caught up by the schedule.
		const db = openDb();
		db.prepare("DELETE FROM profile_value_sources").run();
		db.prepare("DELETE FROM profile_values").run();
		db.close();
		expect(await profileValuesService.syncPending()).toBeGreaterThan(0);
		expect(rowsOf(person)).toEqual(before);
	});

	it("lets a form with answers change only its marks, and rebuilds", async () => {
		const marked = JSON.parse(JSON.stringify(schema));
		marked.pages[0].elements[0].searchVisibility = "managers";
		await formsService.update(older, { schema: marked });
		expect(rowsOf(person).find((r) => r.key === "programme")?.visibility).toBe(
			"members",
		);
		const status = rowsOf(person).find(
			(r) => r.key === "status" && r.formId === older,
		);
		expect(status?.visibility).toBe("managers");

		const changed = JSON.parse(JSON.stringify(schema));
		changed.pages[0].elements[0].title = "Another title";
		await expect(
			formsService.update(older, { schema: changed }),
		).rejects.toThrow(FormLockedError);
	});

	it("shows each viewer only what they may see", async () => {
		const member = user();
		cleanups.push(createTestMembership(member, "associated").cleanup);
		const noTier = user();
		const manager = user();
		await scopesService.grantRole(manager, chapter.id, "representative");

		expect(await profileAccess(person, person)).toBe("own");
		expect(await profileAccess(manager, person)).toBe("managers");
		expect(await profileAccess(member, person)).toBe("members");
		expect(await profileAccess(noTier, person)).toBe("none");
		expect(await profileAccess(null, person)).toBe("none");

		const keys = async (access: Awaited<ReturnType<typeof profileAccess>>) =>
			(await profileValuesService.forPerson(person, access)).map((f) => f.key);
		expect(await keys("members")).not.toContain("source");
		expect(await keys("members")).toContain("programme");
		expect(await keys("managers")).toContain("source");
		expect(await keys("own")).toContain("motto");
		expect(await keys("none")).toEqual([]);

		const universities = (
			await profileValuesService.forPerson(person, "members")
		).find((f) => f.key === "university");
		expect(universities).toMatchObject({
			title: "University",
			values: [{ value: "tud", label: "TU Delft" }],
		});
	});
});
