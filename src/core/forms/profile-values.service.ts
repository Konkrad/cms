import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "~/core/db/connection";
import {
	extractProfileValues,
	facetNames,
	type ProfileVisibility,
} from "~/core/forms/profile-marks";
import { isProfilePurpose, PROFILE_PURPOSES } from "~/core/forms/purposes";
import { formResults } from "~/core/forms/schema/form-results";
import { forms } from "~/core/forms/schema/forms";
import {
	profileValueSources,
	profileValues,
} from "~/core/forms/schema/profile-values";
import { membershipsService } from "~/core/memberships/memberships.service";
import { ADMIN_ACCESS, rolesSatisfying } from "~/core/scopes/access";
import { scopesService } from "~/core/scopes/scopes.service";

/**
 * The cached profile values (#147), server-only. Forms stay the only source of what we know
 * about a person; this table holds the marked answers of results of forms with a profile
 * purpose, so profiles, the member directory and search can read them. Saving a result writes
 * its rows at once; the `profile-values` schedule catches up results written another way
 * (seeds, imports) and forms whose marks changed. Everything here can be deleted and rebuilt.
 */

/**
 * What a viewer may see of a person's values: `own` (all of their own), `managers` (values
 * marked `members` and `managers`), `members` (values marked `members`), `none`.
 */
export type ProfileAccess = "own" | "managers" | "members" | "none";

/** One key of a person's profile, values in form order. */
export interface ProfileField {
	key: string;
	/** The question's title from the form. */
	title: string;
	values: { value: string; label: string }[];
}

export const visibilitiesFor = (access: ProfileAccess): ProfileVisibility[] =>
	access === "own" || access === "managers"
		? ["members", "managers"]
		: access === "members"
			? ["members"]
			: [];

/** Whether the user holds a membership tier (associated or full): "members" in #147-#149. */
export async function hasMembershipTier(
	userId: string | null | undefined,
): Promise<boolean> {
	return !!userId && membershipsService.hasTier(userId, "associated");
}

/**
 * Whether the viewer manages the person: a managing role on a scope the person belongs to
 * (inherited from above), or on the root.
 */
export async function managesPerson(
	viewerId: string,
	personId: string,
): Promise<boolean> {
	const managed = await scopesService.listScopesWithRole(
		viewerId,
		rolesSatisfying(ADMIN_ACCESS),
	);
	if (managed.length === 0) return false;
	if (managed.some((s) => !s.parentId)) return true;
	const managedIds = new Set(managed.map((s) => s.id));
	const theirs = await scopesService.listUserScopes(personId);
	return theirs.some((s) => managedIds.has(s.id));
}

/** Which of a person's values the viewer may see. */
export async function profileAccess(
	viewerId: string | null | undefined,
	personId: string,
): Promise<ProfileAccess> {
	if (!viewerId) return "none";
	if (viewerId === personId) return "own";
	if (await managesPerson(viewerId, personId)) return "managers";
	return (await hasMembershipTier(viewerId)) ? "members" : "none";
}

/** Marks the rows that count: per person and key, those of their newest result with the key. */
function refreshCurrent(userId: string) {
	db.run(sql`UPDATE profile_values SET current = (answered_at = (
		SELECT max(p2.answered_at) FROM profile_values p2
		WHERE p2.user_id = profile_values.user_id AND p2.key = profile_values.key
	)) WHERE user_id = ${userId}`);
}

export const profileValuesService = {
	/**
	 * The facet names of the keys (`university` -> "Universities", the `searchFacet` marks of
	 * the forms with a profile purpose): the keys members pick in the search overlay.
	 */
	async facetNames(): Promise<Record<string, string>> {
		const rows = await db
			.select({ schema: forms.schema })
			.from(forms)
			.where(inArray(forms.purpose, [...PROFILE_PURPOSES]));
		return Object.assign({}, ...rows.map((r) => facetNames(r.schema)));
	},

	/**
	 * Writes the values of one result (after it was saved): its previous rows and those of the
	 * person's older results of the same form are replaced. Results of other forms (surveys,
	 * forms about an item) write nothing.
	 */
	async syncResult(resultId: string): Promise<void> {
		const [row] = await db
			.select({
				result: formResults,
				schema: forms.schema,
				purpose: forms.purpose,
				formUpdatedAt: forms.updatedAt,
			})
			.from(formResults)
			.innerJoin(forms, eq(forms.id, formResults.formId))
			.where(eq(formResults.id, resultId));
		if (!row) return;
		const { result } = row;
		const userId = result.userId;
		if (!userId || result.subjectRef || !isProfilePurpose(row.purpose)) return;

		// Only the person's newest result of a form counts for that form.
		const [newest] = await db
			.select({ id: formResults.id })
			.from(formResults)
			.where(
				and(
					eq(formResults.formId, result.formId),
					eq(formResults.userId, userId),
					isNull(formResults.subjectRef),
				),
			)
			.orderBy(desc(formResults.createdAt), desc(formResults.id))
			.limit(1);
		const values =
			newest?.id === result.id
				? extractProfileValues(row.schema, result.answers)
				: [];

		db.transaction((tx) => {
			tx.delete(profileValues)
				.where(
					or(
						eq(profileValues.resultId, result.id),
						and(
							eq(profileValues.userId, userId),
							eq(profileValues.formId, result.formId),
						),
					),
				)
				.run();
			if (values.length)
				tx.insert(profileValues)
					.values(
						values.map((v, position) => ({
							id: crypto.randomUUID(),
							userId,
							formId: result.formId,
							resultId: result.id,
							key: v.key,
							value: v.value,
							label: v.label,
							question: v.question,
							visibility: v.visibility,
							position,
							answeredAt: result.createdAt,
						})),
					)
					.run();
			tx.insert(profileValueSources)
				.values({
					resultId: result.id,
					resultAt: result.createdAt,
					formUpdatedAt: row.formUpdatedAt,
				})
				.onConflictDoUpdate({
					target: profileValueSources.resultId,
					set: { resultAt: result.createdAt, formUpdatedAt: row.formUpdatedAt },
				})
				.run();
		});
		refreshCurrent(userId);
		// Loaded late: the search index reads this module's tables (and articles/notes).
		const { searchIndexService } = await import(
			"~/core/search/search-index.service"
		);
		await searchIndexService.syncPeople([userId]);
	},

	/**
	 * One run of the `profile-values` schedule: writes results not in the table yet, saved
	 * again, or whose form changed since (marks); returns how many were written.
	 */
	async syncPending(): Promise<number> {
		const stale = await db
			.select({ id: formResults.id })
			.from(formResults)
			.innerJoin(forms, eq(forms.id, formResults.formId))
			.leftJoin(
				profileValueSources,
				eq(profileValueSources.resultId, formResults.id),
			)
			.where(
				and(
					inArray(forms.purpose, [...PROFILE_PURPOSES]),
					isNull(formResults.subjectRef),
					or(
						isNull(profileValueSources.resultId),
						ne(profileValueSources.resultAt, formResults.createdAt),
						ne(profileValueSources.formUpdatedAt, forms.updatedAt),
					),
				),
			)
			.orderBy(asc(formResults.createdAt));
		for (const { id } of stale) await this.syncResult(id);
		return stale.length;
	},

	/** Rewrites the values of every result of a form (its marks changed). */
	async rebuildForm(formId: string): Promise<void> {
		const results = await db
			.select({ id: formResults.id })
			.from(formResults)
			.where(eq(formResults.formId, formId))
			.orderBy(asc(formResults.createdAt));
		for (const { id } of results) await this.syncResult(id);
	},

	/** Deletes the whole cache and writes it again from the stored answers. */
	async rebuildAll(): Promise<number> {
		db.delete(profileValues).run();
		db.delete(profileValueSources).run();
		return this.syncPending();
	},

	/** A person's current values the viewer may see, grouped by key in form order. */
	async forPerson(
		userId: string,
		access: ProfileAccess,
	): Promise<ProfileField[]> {
		const visibilities = visibilitiesFor(access);
		if (visibilities.length === 0) return [];
		const rows = await db
			.select({
				key: profileValues.key,
				value: profileValues.value,
				label: profileValues.label,
				question: profileValues.question,
			})
			.from(profileValues)
			.where(
				and(
					eq(profileValues.userId, userId),
					eq(profileValues.current, true),
					inArray(profileValues.visibility, visibilities),
				),
			)
			.orderBy(desc(profileValues.answeredAt), asc(profileValues.position));
		const byKey = new Map<string, ProfileField>();
		for (const r of rows) {
			let field = byKey.get(r.key);
			if (!field) {
				field = { key: r.key, title: r.question, values: [] };
				byKey.set(r.key, field);
			}
			if (!field.values.some((v) => v.value === r.value))
				field.values.push({ value: r.value, label: r.label });
		}
		return [...byKey.values()];
	},

	/** Ids of the results whose values are in the person's current profile. */
	async resultIdsShown(userId: string): Promise<Set<string>> {
		const rows = await db
			.selectDistinct({ resultId: profileValues.resultId })
			.from(profileValues)
			.where(
				and(eq(profileValues.userId, userId), eq(profileValues.current, true)),
			);
		return new Set(rows.map((r) => r.resultId));
	},
};
