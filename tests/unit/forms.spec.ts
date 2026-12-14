import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	answerRows,
	FormAnswerError,
	validateAnswers,
} from "~/core/forms/answers";
import { formResultsService } from "~/core/forms/form-results.service";
import {
	FormInputError,
	FormLockedError,
	formsService,
	workflowFormsService,
} from "~/core/forms/forms.service";
import { FormAccessError, forms } from "~/core/forms/forms-api";
import { isSurveyForm } from "~/core/forms/purposes";
import type { Scope } from "~/core/scopes/schema/scopes";
import { scopesService } from "~/core/scopes/scopes.service";
import { createTestEvent, createTestUser, openDb } from "./helpers";

const tag = Date.now().toString(36);
const PURPOSE = `test.purpose-${tag}`;
const WORKFLOW = `test.workflow-${tag}`;
const API_PURPOSE = `test.api-${tag}`;
const cleanups: Array<() => void> = [];
let root: Scope;
let region: Scope;
let chapter: Scope;
let otherRegion: Scope;
let author: string;

const schema = {
	pages: [
		{
			name: "p1",
			elements: [
				{ type: "text", name: "name", title: "Name", isRequired: true },
				{ type: "comment", name: "story", title: "Story" },
				{
					type: "radiogroup",
					name: "size",
					title: "Size",
					choices: [
						{ value: "s", text: "Small" },
						{ value: "l", text: "Large" },
					],
				},
				{
					type: "checkbox",
					name: "days",
					title: "Days",
					choices: ["mon", "tue"],
				},
				{ type: "rating", name: "score", title: "Score", rateMax: 5 },
				{ type: "boolean", name: "ok", title: "OK?" },
				{
					type: "text",
					name: "why",
					title: "Why",
					isRequired: true,
					visibleIf: "{size} = 'l'",
				},
			],
		},
	],
};

async function form(scopeId: string, purpose: string | null = PURPOSE) {
	return formsService.create({
		scopeId,
		title: `Form ${tag}`,
		slug: `form-${tag}`,
		schema,
		purpose,
		createdBy: author,
	});
}

beforeAll(async () => {
	root = await scopesService.ensureRoot();
	region = await scopesService.create(
		{ parentId: root.id, kind: "region", slug: `fr-${tag}`, name: "FR" },
		new Set(),
	);
	chapter = await scopesService.create(
		{ parentId: region.id, kind: "chapter", slug: "city", name: "City" },
		new Set(),
	);
	otherRegion = await scopesService.create(
		{ parentId: root.id, kind: "region", slug: `fo-${tag}`, name: "FO" },
		new Set(),
	);
	const u = createTestUser();
	cleanups.push(u.cleanup);
	author = u.userId;
});

afterAll(() => {
	for (const c of cleanups.reverse()) c();
	const db = openDb();
	for (const s of [chapter, region, otherRegion]) {
		db.prepare(
			"DELETE FROM form_results WHERE form_id IN (SELECT id FROM forms WHERE scope_id = ?)",
		).run(s.id);
		db.prepare("DELETE FROM forms WHERE scope_id = ?").run(s.id);
	}
	for (const p of [PURPOSE, WORKFLOW, API_PURPOSE]) {
		db.prepare(
			"DELETE FROM form_results WHERE form_id IN (SELECT id FROM forms WHERE purpose = ?)",
		).run(p);
		db.prepare("DELETE FROM forms WHERE purpose = ?").run(p);
	}
	for (const s of [chapter, region, otherRegion])
		db.prepare("DELETE FROM scopes WHERE id = ?").run(s.id);
	db.close();
});

describe("validateAnswers", () => {
	it("accepts valid answers and coerces form posts", () => {
		expect(
			validateAnswers(schema, {
				name: " Ada ",
				size: "s",
				days: ["mon", "tue", "mon"],
				score: "4",
				ok: "on",
			}),
		).toEqual({
			name: "Ada",
			size: "s",
			days: ["mon", "tue"],
			score: 4,
			ok: true,
		});
	});

	it("rejects a missing required answer, unknown keys and values outside the options", () => {
		const errors = (raw: unknown) => {
			try {
				validateAnswers(schema, raw);
			} catch (error) {
				expect(error).toBeInstanceOf(FormAnswerError);
				return (error as FormAnswerError).fieldErrors;
			}
			throw new Error("expected FormAnswerError");
		};
		expect(errors({})).toHaveProperty("name");
		expect(errors({ name: "x", hack: 1 })).toHaveProperty("hack");
		expect(errors({ name: "x", size: "xl" })).toHaveProperty("size");
		expect(errors({ name: "x", days: ["sun"] })).toHaveProperty("days");
		expect(errors({ name: "x", score: 9 })).toHaveProperty("score");
		expect(errors({ name: "x", ok: "maybe" })).toHaveProperty("ok");
		expect(errors({ name: { html: "<b>" } })).toHaveProperty("name");
		expect(errors({ name: "x".repeat(6000) })).toHaveProperty("name");
	});

	it("requires a conditional question only while it is visible, and drops hidden answers", () => {
		expect(() => validateAnswers(schema, { name: "x", size: "l" })).toThrow(
			FormAnswerError,
		);
		expect(
			validateAnswers(schema, { name: "x", size: "s", why: "hidden" }),
		).toEqual({ name: "x", size: "s" });
	});

	it("keeps free text as plain text: markup is stored verbatim, never sanitized into HTML", () => {
		const story = '<b>bold</b><script>alert("x")</script>\nline two';
		const answers = validateAnswers(schema, { name: "x", story });
		expect(answers.story).toBe(story);
		const rows = answerRows(schema, answers);
		expect(rows.find((r) => r.name === "story")?.answer).toBe(story);
		expect(rows.find((r) => r.name === "name")?.question).toBe("Name");
	});

	it("shows choice labels in answer rows", () => {
		const rows = answerRows(schema, { name: "x", size: "l", ok: false });
		expect(rows.find((r) => r.name === "size")?.answer).toBe("Large");
		expect(rows.find((r) => r.name === "ok")?.answer).toBe("No");
	});
});

describe("locking and duplicate", () => {
	it("locks a form after its first result; settings stay editable; the copy is unlocked", async () => {
		const f = await form(region.id, null);
		const changed = {
			...schema,
			pages: [
				{ ...schema.pages[0], elements: schema.pages[0].elements.slice(0, 1) },
			],
		};
		expect(await formsService.isLocked(f.id)).toBe(false);
		await formsService.update(f.id, { schema: changed });
		await formResultsService.create({
			formId: f.id,
			userId: author,
			answers: { name: "x" },
		});
		expect(await formsService.isLocked(f.id)).toBe(true);
		await expect(formsService.update(f.id, { schema })).rejects.toBeInstanceOf(
			FormLockedError,
		);
		// The unchanged schema and other settings are fine.
		const renamed = await formsService.update(f.id, {
			schema: changed,
			title: "Renamed",
		});
		expect(renamed?.title).toBe("Renamed");

		const copy = await formsService.duplicate(f.id, author);
		expect(copy.id).not.toBe(f.id);
		expect(copy.scopeId).toBe(region.id);
		expect(copy.schema).toEqual(renamed?.schema);
		expect(copy.slug).not.toBe(f.slug);
		expect(await formsService.isLocked(copy.id)).toBe(false);
		await formsService.update(copy.id, { schema });
		expect((await formsService.getById(copy.id))?.schema).toEqual(schema);
	});
});

describe("workflow forms", () => {
	it("are never duplicated", async () => {
		const f = await form(region.id);
		await expect(formsService.duplicate(f.id, author)).rejects.toBeInstanceOf(
			FormInputError,
		);
	});
});

describe("workflow forms", () => {
	it("exist empty on the organisation from the start and are skipped until they have questions", async () => {
		const purposes = [{ purpose: WORKFLOW, label: "Test workflow" }];
		await workflowFormsService.ensureAll(purposes, author);
		await workflowFormsService.ensureAll(purposes, author);
		const db = openDb();
		const rows = db
			.prepare("SELECT id FROM forms WHERE purpose = ?")
			.all(WORKFLOW);
		db.close();
		expect(rows).toHaveLength(1);
		const empty = await workflowFormsService.get(WORKFLOW);
		expect(empty?.scopeId).toBe(root.id);
		expect(empty && formsService.questions(empty)).toHaveLength(0);
		expect(await workflowFormsService.active(WORKFLOW)).toBeUndefined();
		expect(await forms.active(WORKFLOW)).toBeNull();

		if (!empty) throw new Error("no workflow form");
		await formsService.update(empty.id, { schema });
		expect((await forms.active(WORKFLOW))?.id).toBe(empty.id);
		// A chapter's form with the same purpose is never the workflow's.
		await form(region.id, WORKFLOW);
		expect((await forms.active(WORKFLOW))?.id).toBe(empty.id);
	});

	it("only surveys and the onboarding survey are filled on their own page", () => {
		expect(isSurveyForm({ purpose: null })).toBe(true);
		expect(isSurveyForm({ purpose: "core.onboarding" })).toBe(false);
		expect(isSurveyForm({ purpose: "events.proposal" })).toBe(false);
	});
});

describe("module API", () => {
	it("active, submit and resultsFor (managers of the item's scope only)", async () => {
		const manager = createTestUser();
		const member = createTestUser();
		cleanups.push(manager.cleanup, member.cleanup);
		await scopesService.grantRole(manager.userId, region.id, "representative");
		await scopesService.join(member.userId, chapter.id);
		const event = createTestEvent(author, { scopeId: chapter.id });
		cleanups.push(event.cleanup);
		const ref = `events:event:${event.eventId}`;

		const f = await form(root.id, API_PURPOSE);
		const active = await forms.active(API_PURPOSE);
		expect(active?.id).toBe(f.id);
		expect(active?.questions.map((q) => q.name)).toContain("story");

		await expect(
			forms.submit({ userId: author }, f.id, { subjectRef: ref, answers: {} }),
		).rejects.toBeInstanceOf(FormAnswerError);
		const saved = await forms.submit({ userId: author }, f.id, {
			subjectRef: ref,
			answers: { name: "Ada", story: "<i>plain</i>" },
		});
		expect(saved.answers).toEqual({ name: "Ada", story: "<i>plain</i>" });
		expect(await formsService.isLocked(f.id)).toBe(true);

		const results = await forms.resultsFor({ userId: manager.userId }, ref);
		expect(results).toHaveLength(1);
		expect(results[0].rows.find((r) => r.name === "story")?.answer).toBe(
			"<i>plain</i>",
		);
		await expect(
			forms.resultsFor({ userId: member.userId }, ref),
		).rejects.toBeInstanceOf(FormAccessError);
		await expect(
			forms.resultsFor({ userId: manager.userId }, "events:event:missing"),
		).rejects.toBeInstanceOf(FormAccessError);
	});
});
