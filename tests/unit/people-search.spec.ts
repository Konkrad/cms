import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formResultsService } from "~/core/forms/form-results.service";
import {
	formAssignmentsService,
	formsService,
} from "~/core/forms/forms.service";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import { peopleFilterOptions } from "~/core/registry/people-filters";
import { peopleSearchService } from "~/core/users/people-search.service";
import { qualificationsService } from "~/modules/qualifications/service";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

const tag = Date.now().toString(36);
const cleanups: Array<() => void | Promise<void>> = [];
let rootId: string;
let ada: string;
let bob: string;
let cleo: string;
let openType: string;
let closedType: string;

function user(name: string, familyName: string) {
	const u = createTestUser();
	const db = openDb();
	db.prepare("UPDATE users SET name = ?, family_name = ? WHERE id = ?").run(
		name,
		familyName,
		u.userId,
	);
	db.close();
	cleanups.push(u.cleanup);
	return u.userId;
}

function holds(userId: string, typeId: string, status = "approved") {
	const db = openDb();
	db.prepare(
		"INSERT INTO user_qualifications (id, user_id, type_id, status) VALUES (?, ?, ?, ?)",
	).run(crypto.randomUUID(), userId, typeId, status);
	db.close();
}

const names = async (query: Parameters<typeof peopleSearchService.search>[0]) =>
	(await peopleSearchService.search(query)).map((p) => p.name).sort();

beforeAll(async () => {
	rootId = ensureRootScope();
	ada = user(`Ada${tag}`, "Lovelace");
	bob = user(`Bob${tag}`, "Builder");
	cleo = user(`Cleo${tag}`, "Patra");
	openType = (
		await qualificationsService.createType({
			scopeId: rootId,
			slug: `grad-${tag}`,
			label: "Graduate",
			grantsMembershipTier: "associated",
			searchableByMembers: true,
		})
	).id;
	closedType = (
		await qualificationsService.createType({
			scopeId: rootId,
			slug: `student-${tag}`,
			label: "Student",
			grantsMembershipTier: "associated",
		})
	).id;
	holds(ada, openType);
	holds(bob, openType, "pending");
	holds(bob, closedType);
	holds(cleo, closedType);

	const form = await formsService.create({
		scopeId: rootId,
		title: "Sign-up",
		slug: `signup-${tag}`,
		schema: {
			pages: [
				{
					name: "p",
					elements: [
						{
							type: "dropdown",
							name: "field",
							title: "Field of study",
							choices: ["engineering", "law"],
						},
						{ type: "comment", name: "hobbies", title: "Hobbies" },
					],
				},
			],
		},
		purpose: ONBOARDING_PURPOSE,
		createdBy: null,
	});
	await formAssignmentsService.setActive(ONBOARDING_PURPOSE, rootId, form.id);
	await formResultsService.create({
		formId: form.id,
		userId: ada,
		answers: { field: "engineering", hobbies: "Chess and climbing" },
	});
	await formResultsService.create({
		formId: form.id,
		userId: cleo,
		answers: { field: "law", hobbies: "Climbing" },
	});
	cleanups.push(async () => {
		await formAssignmentsService.setActive(ONBOARDING_PURPOSE, rootId, null);
		const db = openDb();
		db.prepare("DELETE FROM form_results WHERE form_id = ?").run(form.id);
		db.prepare("DELETE FROM forms WHERE id = ?").run(form.id);
		db.prepare("DELETE FROM user_qualifications WHERE type_id IN (?, ?)").run(
			openType,
			closedType,
		);
		db.prepare("DELETE FROM qualification_types WHERE id IN (?, ?)").run(
			openType,
			closedType,
		);
		db.close();
	});
});

afterAll(async () => {
	for (const c of cleanups.reverse()) await c();
});

describe("people search: members", () => {
	it("finds by name and by qualifications marked searchable, approved only", async () => {
		expect(await names({ audience: "members", name: `ada${tag}` })).toEqual([
			`Ada${tag}`,
		]);
		expect(
			await names({
				audience: "members",
				filters: { "qualifications.type": openType },
			}),
		).toEqual([`Ada${tag}`]);
	});

	it("cannot search by a qualification not marked searchable, nor by answers", async () => {
		expect(
			await names({
				audience: "members",
				filters: { "qualifications.type": closedType },
			}),
		).toEqual([]);
		const offered = (await peopleFilterOptions("members"))
			.find((f) => f.id === "qualifications.type")
			?.options.map((o) => o.value);
		expect(offered).toContain(openType);
		expect(offered).not.toContain(closedType);
		// Answers are ignored for members: no criterion left, nobody.
		expect(
			await names({ audience: "members", answers: { field: "law" } }),
		).toEqual([]);
	});

	it("lists nobody without a criterion", async () => {
		expect(await names({ audience: "members" })).toEqual([]);
		expect(await names({ audience: "members", name: "a" })).toEqual([]);
	});
});

describe("people search: managers", () => {
	it("search by any qualification and by sign-up answers, all criteria combined", async () => {
		expect(
			await names({
				audience: "managers",
				filters: { "qualifications.type": closedType },
			}),
		).toEqual([`Bob${tag}`, `Cleo${tag}`]);
		expect(
			await names({ audience: "managers", answers: { field: "engineering" } }),
		).toEqual([`Ada${tag}`]);
		// Free text: contained, any case.
		expect(
			await names({ audience: "managers", answers: { hobbies: "CLIMB" } }),
		).toEqual([`Ada${tag}`, `Cleo${tag}`]);
		expect(
			await names({
				audience: "managers",
				answers: { hobbies: "climb" },
				filters: { "qualifications.type": closedType },
			}),
		).toEqual([`Cleo${tag}`]);
	});

	it("stays within the given members (a scope's subtree)", async () => {
		expect(
			await names({
				audience: "managers",
				answers: { hobbies: "climb" },
				within: [cleo, bob],
			}),
		).toEqual([`Cleo${tag}`]);
		// The members alone are no criterion.
		expect(await names({ audience: "managers", within: [cleo, bob] })).toEqual(
			[],
		);
	});

	it("offers the sign-up questions, choices as values", async () => {
		const questions = await peopleSearchService.answerFilters();
		expect(questions.map((q) => q.name)).toEqual(["field", "hobbies"]);
		expect(questions[0].choices.map((c) => c.value)).toEqual([
			"engineering",
			"law",
		]);
		expect(questions[1].choices).toEqual([]);
	});
});
