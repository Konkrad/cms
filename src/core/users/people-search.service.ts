import { and, asc, inArray, sql } from "drizzle-orm";
import { db } from "~/core/db/connection";
import { formQuestions } from "~/core/forms/answers";
import { formResultsService } from "~/core/forms/form-results.service";
import { formAssignmentsService } from "~/core/forms/forms.service";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import { peopleMatchingFilters } from "~/core/registry/people-filters";
import type { PeopleSearchAudience } from "~/core/router/modules";
import { getRootScope } from "~/core/scopes/access";
import { publicUserThumbnailUrl } from "~/core/users/public-user";
import { users } from "~/core/users/schema";

/**
 * People search (server-only). Members find people by name and by what modules let members
 * search by (e.g. qualifications marked searchable); a scope's managers also by any module
 * filter and by the answers to the sign-up (onboarding) form, among the members of their
 * scope. Results are public profiles only; answers never leave this service.
 */

/** Shorter names are not searched. */
export const PEOPLE_NAME_MIN_LENGTH = 2;
const DEFAULT_LIMIT = 50;

/** Question types answered by picking from a list: matched exactly, else by contained text. */
const CHOICE_TYPES = new Set([
	"radiogroup",
	"dropdown",
	"checkbox",
	"tagbox",
	"boolean",
	"rating",
	"imagepicker",
]);

export interface PeopleQuery {
	audience: PeopleSearchAudience;
	/** Part of the first or family name. */
	name?: string;
	/** Module filter id → picked value. */
	filters?: Readonly<Record<string, string>>;
	/** Managers only: sign-up form question name → picked choice or text it contains. */
	answers?: Readonly<Record<string, string>>;
	/** Only among these people (a scope's members); omitted = everyone. */
	within?: readonly string[];
	limit?: number;
}

export interface PersonResult {
	id: string;
	name: string;
	familyName: string;
	profilePictureSmallUrl: string | null;
}

/** A question of the sign-up form people can be searched by. */
export interface AnswerFilter {
	name: string;
	title: string;
	/** Values to pick from; empty = free text (matched as contained text). */
	choices: Array<{ value: string; label: string }>;
}

async function onboardingForm() {
	const root = await getRootScope();
	return root
		? formAssignmentsService.activeFor(ONBOARDING_PURPOSE, root.id)
		: undefined;
}

function answerMatches(answer: unknown, wanted: string, choice: boolean) {
	const values = Array.isArray(answer) ? answer : [answer];
	return values.some((v) => {
		if (v === null || v === undefined) return false;
		const text = String(v);
		return choice
			? text === wanted
			: text.toLowerCase().includes(wanted.toLowerCase());
	});
}

const intersect = (a: Set<string> | null, b: Set<string>) =>
	a ? new Set([...a].filter((x) => b.has(x))) : b;

export const peopleSearchService = {
	/** The questions of the active sign-up form people can be searched by (managers). */
	async answerFilters(): Promise<AnswerFilter[]> {
		const form = await onboardingForm();
		if (!form) return [];
		const questions = formQuestions(form.schema);
		const repeated = (title: string) =>
			questions.filter((q) => q.title === title).length > 1;
		return questions.map((q) => ({
			name: q.name,
			// Titles may repeat (one question per condition): the name tells them apart.
			title: repeated(q.title) ? `${q.title} (${q.name})` : q.title,
			choices: CHOICE_TYPES.has(q.type)
				? q.type === "boolean"
					? [
							{ value: "true", label: "✓" },
							{ value: "false", label: "✗" },
						]
					: q.choices.map((c) => ({ value: String(c.value), label: c.text }))
				: [],
		}));
	},

	/**
	 * People matching every given criterion, by name. Nothing (no criterion) finds nobody, so
	 * the directory cannot be listed whole.
	 */
	async search(query: PeopleQuery): Promise<PersonResult[]> {
		const name = query.name?.trim() ?? "";
		const answers = Object.entries(query.answers ?? {}).filter(([, v]) =>
			v.trim(),
		);
		let ids = await peopleMatchingFilters(query.filters ?? {}, query.audience);
		if (query.audience === "managers" && answers.length > 0) {
			const form = await onboardingForm();
			const questions = new Map(
				(form ? formQuestions(form.schema) : []).map((q) => [q.name, q]),
			);
			const results = form ? await formResultsService.getByForm(form.id) : [];
			const matching = new Set(
				results
					.filter((r) =>
						answers.every(([key, wanted]) => {
							const q = questions.get(key);
							return (
								!!q &&
								answerMatches(
									(r.answers as Record<string, unknown>)?.[key],
									wanted.trim(),
									CHOICE_TYPES.has(q.type),
								)
							);
						}),
					)
					.flatMap((r) => (r.userId ? [r.userId] : [])),
			);
			ids = intersect(ids, matching);
		}
		const byName = name.length >= PEOPLE_NAME_MIN_LENGTH;
		// No criterion: nobody (the scope's members alone are no criterion).
		if (!byName && ids === null) return [];
		if (query.within) ids = intersect(ids, new Set(query.within));
		if (ids && ids.size === 0) return [];
		const pattern = `%${name.toLowerCase()}%`;
		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				familyName: users.familyName,
				profilePicture: users.profilePicture,
				profilePictureSmall: users.profilePictureSmall,
			})
			.from(users)
			.where(
				and(
					ids ? inArray(users.id, [...ids]) : undefined,
					byName
						? sql`lower(${users.name} || ' ' || ${users.familyName}) like ${pattern}`
						: undefined,
				),
			)
			.orderBy(asc(users.name), asc(users.familyName))
			.limit(query.limit ?? DEFAULT_LIMIT);
		return rows.map(({ profilePicture, profilePictureSmall, ...user }) => ({
			...user,
			profilePictureSmallUrl: publicUserThumbnailUrl({
				profilePicture,
				profilePictureSmall,
			}),
		}));
	},
};
