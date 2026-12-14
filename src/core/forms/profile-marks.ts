import { Serializer } from "survey-core";
import type { FormAnswers } from "~/core/forms/schema/form-results";
import type { FormSchema } from "~/core/forms/schema/forms";
import { t } from "~/core/i18n";

/**
 * Profile marks (#147): custom SurveyJS question properties that say which answers of a
 * form with a profile purpose may be shown on profiles and searched. Client-safe.
 *
 * - `searchKey`: what the value means, stable across forms (`university`); several questions
 *   may share one key.
 * - `searchVisibility`: `members` (members with a membership tier) or `managers` (the default
 *   when only a key is set: private unless said otherwise).
 * - `searchFacet`: a short name ("Universities") under which members pick the key in the
 *   search overlay (#149); only for keys marked for members.
 */

export const PROFILE_VISIBILITIES = ["members", "managers"] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

const KEY_PATTERN = /^[a-z][a-z0-9_]{0,49}$/;
/** Longest facet name. */
const MAX_FACET_LENGTH = 30;
const MARKS = new Set(["searchKey", "searchVisibility", "searchFacet"]);
/** Longest free-text value kept (longer answers are cut). */
const MAX_VALUE_LENGTH = 200;

let registered = false;
/** Registers the mark properties with SurveyJS once, so its models keep and read them. */
export function registerProfileMarks(): void {
	if (registered) return;
	registered = true;
	if (!Serializer.findProperty("question", "searchKey"))
		Serializer.addProperty("question", {
			name: "searchKey",
			category: "general",
		});
	if (!Serializer.findProperty("question", "searchVisibility"))
		Serializer.addProperty("question", {
			name: "searchVisibility",
			category: "general",
			choices: [...PROFILE_VISIBILITIES],
		});
	if (!Serializer.findProperty("question", "searchFacet"))
		Serializer.addProperty("question", {
			name: "searchFacet",
			category: "general",
		});
}
registerProfileMarks();

/** One marked value of a result, as the value table stores it. */
export interface ExtractedProfileValue {
	key: string;
	/** The stored answer as text (a choice's value, free text as typed). */
	value: string;
	/** What people read: the choice's text from the form, free text as typed. */
	label: string;
	/** The question's title (the heading of the key on profiles). */
	question: string;
	visibility: ProfileVisibility;
}

type Element = Record<string, any>;

/** A SurveyJS text that may be localized (`{ default, de }`). */
function text(value: unknown): string {
	if (value == null) return "";
	if (typeof value === "object") {
		const localized = value as Record<string, unknown>;
		return String(localized.default ?? Object.values(localized)[0] ?? "");
	}
	return String(value);
}

function topElements(schema: FormSchema): Element[] {
	const pages = Array.isArray(schema?.pages) ? schema.pages : [];
	return [
		...(Array.isArray(schema?.elements) ? schema.elements : []),
		...pages.flatMap((p: Element) =>
			Array.isArray(p?.elements) ? p.elements : [],
		),
	];
}

const childElements = (el: Element): Element[] =>
	Array.isArray(el.elements) ? el.elements : [];

/** Every question element of a schema, nested and template elements included. */
function allQuestions(elements: Element[]): Element[] {
	return elements.flatMap((el) => {
		if (!el || typeof el !== "object") return [];
		if (el.type === "panel") return allQuestions(childElements(el));
		if (el.type === "paneldynamic")
			return [
				el,
				...allQuestions(
					Array.isArray(el.templateElements) ? el.templateElements : [],
				),
			];
		return [el];
	});
}

/** Whether any question of the schema carries a mark. */
export function schemaHasMarks(schema: FormSchema): boolean {
	return allQuestions(topElements(schema)).some((q) =>
		[...MARKS].some((m) => q[m] !== undefined),
	);
}

/** Problems with the marks of a schema (bad key, unknown visibility); empty when fine. */
export function markProblems(schema: FormSchema): string[] {
	const problems: string[] = [];
	for (const q of allQuestions(topElements(schema))) {
		const name = String(q.name ?? "");
		if (q.searchKey !== undefined && !KEY_PATTERN.test(String(q.searchKey)))
			problems.push(t("core.forms.marks.badKey", { name }));
		if (
			q.searchVisibility !== undefined &&
			!PROFILE_VISIBILITIES.includes(q.searchVisibility)
		)
			problems.push(t("core.forms.marks.badVisibility", { name }));
		if (q.searchVisibility !== undefined && q.searchKey === undefined)
			problems.push(t("core.forms.marks.visibilityWithoutKey", { name }));
		if (
			q.searchFacet !== undefined &&
			(typeof q.searchFacet !== "string" ||
				!q.searchFacet.trim() ||
				q.searchFacet.length > MAX_FACET_LENGTH ||
				q.searchVisibility !== "members")
		)
			problems.push(
				t("core.forms.marks.badFacet", { name, max: MAX_FACET_LENGTH }),
			);
	}
	return problems;
}

/** The schema without its marks: two schemas that differ only in marks compare equal. */
export function withoutMarks(schema: FormSchema): FormSchema {
	return JSON.parse(
		JSON.stringify(schema, (k, v) => (MARKS.has(k) ? undefined : v)),
	);
}

function choiceLabel(q: Element, value: unknown, answers: FormAnswers): string {
	if (q.type === "boolean") {
		const yes = value === true || value === "true";
		return (
			text(yes ? q.labelTrue : q.labelFalse) ||
			(yes ? t("core.common.yes") : t("core.common.no"))
		);
	}
	const choices: unknown[] = Array.isArray(q.choices) ? q.choices : [];
	for (const c of choices) {
		const choiceValue =
			c && typeof c === "object" ? (c as Element).value : (c as unknown);
		if (String(choiceValue) === String(value))
			return (
				(c && typeof c === "object" ? text((c as Element).text) : "") ||
				String(choiceValue)
			);
	}
	if (String(value) === "other" && (q.hasOther || q.showOtherItem)) {
		const comment = answers[`${q.name}-Comment`];
		return typeof comment === "string" && comment.trim()
			? comment.trim().slice(0, MAX_VALUE_LENGTH)
			: text(q.otherText) || t("core.forms.marks.other");
	}
	return String(value).trim().slice(0, MAX_VALUE_LENGTH);
}

function collect(
	elements: Element[],
	answers: FormAnswers,
	out: ExtractedProfileValue[],
): void {
	for (const el of elements) {
		if (!el || typeof el !== "object") continue;
		if (el.type === "panel") {
			collect(childElements(el), answers, out);
			continue;
		}
		if (el.type === "paneldynamic") {
			const entries = answers[String(el.name)];
			const template = Array.isArray(el.templateElements)
				? el.templateElements
				: [];
			if (Array.isArray(entries))
				for (const entry of entries)
					if (entry && typeof entry === "object" && !Array.isArray(entry))
						collect(template, entry as FormAnswers, out);
			continue;
		}
		if (typeof el.searchKey !== "string" || !KEY_PATTERN.test(el.searchKey))
			continue;
		const answer = answers[String(el.name)];
		const list = Array.isArray(answer) ? answer : [answer];
		for (const v of list) {
			if (v === null || v === undefined || typeof v === "object") continue;
			const value = String(v).trim().slice(0, MAX_VALUE_LENGTH);
			if (!value) continue;
			out.push({
				key: el.searchKey,
				value,
				label: choiceLabel(el, v, answers),
				question: text(el.title) || String(el.name),
				visibility: el.searchVisibility === "members" ? "members" : "managers",
			});
		}
	}
}

/**
 * The marked values of one result, in form order: nested and repeating panels included (a
 * repeating panel gives several values for one key), choice values with the form's labels,
 * free text as typed. The same key and value appear once.
 */
export function extractProfileValues(
	schema: FormSchema,
	answers: FormAnswers,
): ExtractedProfileValue[] {
	const out: ExtractedProfileValue[] = [];
	collect(topElements(schema), answers ?? {}, out);
	const seen = new Set<string>();
	return out.filter((v) => {
		const id = `${v.key}\u0000${v.value}`;
		if (seen.has(id)) return false;
		seen.add(id);
		return true;
	});
}

/** The facet names of a schema's keys (`university` -> "Universities"), for the search. */
export function facetNames(schema: FormSchema): Record<string, string> {
	const out: Record<string, string> = {};
	for (const q of allQuestions(topElements(schema)))
		if (
			typeof q.searchKey === "string" &&
			typeof q.searchFacet === "string" &&
			q.searchFacet.trim() &&
			q.searchVisibility === "members" &&
			!(q.searchKey in out)
		)
			out[q.searchKey] = q.searchFacet.trim().slice(0, MAX_FACET_LENGTH);
	return out;
}
