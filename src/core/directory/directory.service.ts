import {
	and,
	asc,
	count,
	eq,
	inArray,
	isNotNull,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "~/core/db/connection";
import { visibilitiesFor } from "~/core/forms/profile-values.service";
import { profileValues } from "~/core/forms/schema/profile-values";
import { formatCountry, t } from "~/core/i18n";
import { activeMemberIds } from "~/core/memberships/memberships.service";
import { directoryFilters } from "~/core/registry/directory";
import type { DirectoryLevel } from "~/core/router/modules";
import { scopeLabels } from "~/core/scopes/access";
import { scopeMemberships } from "~/core/scopes/schema/scopes";
import { publicUserThumbnailUrl } from "~/core/users/public-user";
import { users } from "~/core/users/schema";

/**
 * The member directory (#148), server-only: members with a membership tier, found by what
 * their profiles say (the profile values marked for the viewer, #147), where they live and the
 * modules' filters. Only members with a tier are ever listed, and never without a criterion,
 * so the directory cannot be harvested.
 */

export type { DirectoryLevel };

/** Who searches, and among whom. */
export interface DirectoryViewer {
	level: DirectoryLevel;
	/** Only members of these scopes (a scope and its subtree); undefined = everyone. */
	scopeIds?: string[];
}

export interface DirectoryQuery {
	/** Profile values: key -> values (any value of a key, every key). */
	values: Record<string, string[]>;
	country?: string | null;
	city?: string | null;
	/** Part of the name. */
	name?: string | null;
	/** Words of the search (#149): an FTS5 expression over names and marked profile values. */
	match?: string | null;
	/** Module filters: filter id -> values. */
	extra: Record<string, string[]>;
	/** 1-based. */
	page: number;
}

export interface DirectoryOption {
	value: string;
	label: string;
	count?: number;
}

export interface DirectoryFilterGroup {
	/** `v.<key>` for profile values, `country`, `city`, `m.<filter id>` for module filters. */
	param: string;
	title: string;
	options: DirectoryOption[];
}

export interface DirectoryPerson {
	id: string;
	name: string;
	familyName: string;
	pictureUrl: string | null;
	/** Role and place: "Local Rep Stockholm · Stockholm, Sweden". */
	line: string;
}

export const DIRECTORY_PAGE_SIZE = 24;
/** Shortest name search. */
export const DIRECTORY_MIN_NAME = 2;

/** Users with a membership tier (associated or full) that has not ended. */
const tiered = () => inArray(users.id, activeMemberIds());

function inScopes(scopeIds: string[] | undefined): SQL | undefined {
	if (!scopeIds) return undefined;
	if (scopeIds.length === 0) return sql`0`;
	return inArray(
		users.id,
		db
			.select({ id: scopeMemberships.userId })
			.from(scopeMemberships)
			.where(inArray(scopeMemberships.scopeId, scopeIds)),
	);
}

/** Whether the query has anything to search by. */
export function hasCriterion(query: DirectoryQuery): boolean {
	return (
		Object.values(query.values).some((v) => v.length > 0) ||
		Object.values(query.extra).some((v) => v.length > 0) ||
		!!query.country ||
		!!query.city ||
		!!query.match ||
		(query.name?.trim().length ?? 0) >= DIRECTORY_MIN_NAME
	);
}

type PersonRow = {
	id: string;
	name: string;
	familyName: string;
	city: string | null;
	countryCode: string | null;
	profilePicture: string | null;
	profilePictureSmall: string | null;
};

const personColumns = {
	id: users.id,
	name: users.name,
	familyName: users.familyName,
	city: users.city,
	countryCode: users.countryCode,
	profilePicture: users.profilePicture,
	profilePictureSmall: users.profilePictureSmall,
};

async function toPeople(rows: PersonRow[]): Promise<DirectoryPerson[]> {
	const labels = await scopeLabels(rows.map((r) => r.id));
	return rows.map((r) => {
		const place = [r.city, r.countryCode ? formatCountry(r.countryCode) : null]
			.filter(Boolean)
			.join(", ");
		return {
			id: r.id,
			name: r.name,
			familyName: r.familyName,
			pictureUrl: publicUserThumbnailUrl(r),
			line: [labels[r.id], place].filter(Boolean).join(" · "),
		};
	});
}

export const directoryService = {
	/**
	 * The filters for this viewer: the distinct profile values marked for them per key (with how
	 * many listed members have each), countries and cities, and the modules' filters.
	 */
	async filters(viewer: DirectoryViewer): Promise<DirectoryFilterGroup[]> {
		const visibilities = visibilitiesFor(viewer.level);
		const people = and(tiered(), inScopes(viewer.scopeIds));
		const valueRows = await db
			.select({
				key: profileValues.key,
				value: profileValues.value,
				label: sql<string>`min(${profileValues.label})`,
				question: sql<string>`min(${profileValues.question})`,
				count: sql<number>`count(DISTINCT ${profileValues.userId})`,
			})
			.from(profileValues)
			.innerJoin(users, eq(users.id, profileValues.userId))
			.where(
				and(
					eq(profileValues.current, true),
					inArray(profileValues.visibility, visibilities),
					people,
				),
			)
			.groupBy(profileValues.key, profileValues.value)
			.orderBy(asc(profileValues.key), asc(sql`min(${profileValues.label})`));
		const byKey = new Map<string, DirectoryFilterGroup>();
		for (const r of valueRows) {
			const param = `v.${r.key}`;
			let group = byKey.get(param);
			if (!group) {
				group = { param, title: r.question, options: [] };
				byKey.set(param, group);
			}
			group.options.push({ value: r.value, label: r.label, count: r.count });
		}

		const countryRows = await db
			.select({ code: users.countryCode, count: count() })
			.from(users)
			.where(and(isNotNull(users.countryCode), people))
			.groupBy(users.countryCode);
		const cityRows = await db
			.select({ city: users.city, count: count() })
			.from(users)
			.where(and(isNotNull(users.city), people))
			.groupBy(users.city)
			.orderBy(asc(users.city));

		const modules = await Promise.all(
			directoryFilters().map(async (f) => ({
				param: `m.${f.id}`,
				title: f.title(),
				options: await f.options(viewer.level),
			})),
		);

		return [
			...byKey.values(),
			{
				param: "country",
				title: t("core.directory.country"),
				options: countryRows
					.filter((r): r is { code: string; count: number } => !!r.code)
					.map((r) => ({
						value: r.code,
						label: formatCountry(r.code) ?? r.code,
						count: r.count,
					}))
					.sort((a, b) => a.label.localeCompare(b.label)),
			},
			{
				param: "city",
				title: t("core.directory.city"),
				options: cityRows
					.filter((r): r is { city: string; count: number } => !!r.city?.trim())
					.map((r) => ({ value: r.city, label: r.city, count: r.count })),
			},
			...modules.filter((m) => m.options.length > 0),
		];
	},

	/**
	 * Members with a tier matching every criterion, by family name, one page at a time. Nothing
	 * without a criterion. Only values marked for the viewer match.
	 */
	async search(
		viewer: DirectoryViewer,
		query: DirectoryQuery,
		pageSize = DIRECTORY_PAGE_SIZE,
	): Promise<{ people: DirectoryPerson[]; total: number }> {
		if (!hasCriterion(query)) return { people: [], total: 0 };
		const visibilities = visibilitiesFor(viewer.level);
		const conditions: (SQL | undefined)[] = [
			tiered(),
			inScopes(viewer.scopeIds),
		];
		for (const [key, values] of Object.entries(query.values)) {
			if (values.length === 0) continue;
			conditions.push(
				inArray(
					users.id,
					db
						.select({ id: profileValues.userId })
						.from(profileValues)
						.where(
							and(
								eq(profileValues.key, key),
								eq(profileValues.current, true),
								inArray(profileValues.visibility, visibilities),
								inArray(profileValues.value, values),
							),
						),
				),
			);
		}
		if (query.country) conditions.push(eq(users.countryCode, query.country));
		if (query.city) conditions.push(eq(users.city, query.city));
		const name = query.name?.trim().toLowerCase();
		if (name && name.length >= DIRECTORY_MIN_NAME)
			conditions.push(
				sql`instr(lower(${users.name} || ' ' || ${users.familyName}), ${name}) > 0`,
			);
		if (query.match)
			conditions.push(
				sql`${users.id} IN (SELECT user_id FROM people_fts WHERE people_fts MATCH ${query.match})`,
			);
		const filters = directoryFilters();
		for (const [id, values] of Object.entries(query.extra)) {
			const filter = filters.find((f) => f.id === id);
			if (!filter || values.length === 0) continue;
			conditions.push(
				inArray(users.id, await filter.match(values, viewer.level)),
			);
		}

		const where = and(...conditions);
		const [{ total }] = await db
			.select({ total: count() })
			.from(users)
			.where(where);
		const page = Math.max(1, Math.floor(query.page) || 1);
		const rows = await db
			.select(personColumns)
			.from(users)
			.where(where)
			.orderBy(asc(users.familyName), asc(users.name), asc(users.id))
			.limit(pageSize)
			.offset((page - 1) * pageSize);
		return { total, people: await toPeople(rows) };
	},

	/**
	 * These people as cards, in the given order, keeping only those listed for this viewer
	 * (a membership tier, within the viewer's scopes): search suggestions.
	 */
	async peopleInOrder(
		viewer: DirectoryViewer,
		ids: readonly string[],
	): Promise<DirectoryPerson[]> {
		if (ids.length === 0) return [];
		const rows = await db
			.select(personColumns)
			.from(users)
			.where(
				and(inArray(users.id, [...ids]), tiered(), inScopes(viewer.scopeIds)),
			);
		const byId = new Map(rows.map((r) => [r.id, r]));
		return toPeople(
			ids.flatMap((id) => {
				const row = byId.get(id);
				return row ? [row] : [];
			}),
		);
	},
};
