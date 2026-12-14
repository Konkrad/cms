import type {
	SearchChip,
	SearchSection,
	SearchType,
	SearchViewData,
} from "~/contracts/search";
import type { StreamItemData } from "~/contracts/stream";
import { getServerSession } from "~/core/auth/server-auth";
import type { StreamRow } from "~/core/content/stream.service";
import { toStreamCards } from "~/core/content/stream-cards";
import {
	directoryService,
	hasCriterion,
} from "~/core/directory/directory.service";
import {
	directoryResults,
	filterHref,
	filtersWithSelection,
	parseDirectoryQuery,
} from "~/core/directory/directory-query";
import { hasMembershipTier } from "~/core/forms/profile-values.service";
import { definePage } from "~/core/router/pages";
import { getSubtreeIds } from "~/core/scopes/access";
import { requestContentFilter } from "~/core/scopes/content-filter";
import {
	SEARCH_MIN_LENGTH,
	searchMatch,
	searchService,
} from "./search.service";

/** Longest query searched (anything after is ignored). */
const MAX_QUERY_LENGTH = 200;
/** Results of each type in the "all" view. */
const ALL_PEOPLE = 6;
const ALL_ITEMS = 5;
/** Results of a type's own list (people are paged like the directory). */
const TYPE_ITEMS = 50;

const TYPES: readonly SearchType[] = ["all", "people", "articles", "notes"];

/**
 * The search page, served by the catch-all at `/search` and under every scope
 * (`/germany/search`): people (for members with a tier: the member directory's rules and
 * filters), articles and notes the viewer may see in that scope's listings (on the root: the
 * whole site, as the news archive shows it). `type` shows one type. Server-only; the view is
 * `search-views.tsx`.
 */
export const searchPage = definePage({
	id: "core.search",
	path: "/search",
	async load(event): Promise<SearchViewData> {
		const params = event.url.searchParams;
		const query = (params.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
		const [filter, viewer] = await Promise.all([
			requestContentFilter(event),
			getServerSession(event),
		]);
		const findsPeople = !!viewer && (await hasMembershipTier(viewer.id));
		const requested = params.get("type") as SearchType | null;
		const type: SearchType =
			requested &&
			TYPES.includes(requested) &&
			(requested !== "people" || findsPeople)
				? requested
				: "all";
		const scopeName = filter.scope.parentId ? filter.scope.name : null;
		const base = {
			query,
			action: event.url.pathname,
			minLength: SEARCH_MIN_LENGTH,
			scopeName,
			type,
		};
		const match = searchMatch(query);

		// People: the directory's rules, with the query's words as one more criterion.
		const directoryViewer = {
			level: "members" as const,
			scopeIds: filter.scope.parentId
				? await getSubtreeIds(filter.scope.id)
				: undefined,
		};
		const peopleFilters =
			findsPeople && type === "people"
				? await directoryService.filters(directoryViewer)
				: [];
		const peopleQuery = {
			...parseDirectoryQuery(params, peopleFilters, "name"),
			match,
		};
		// On the people list a filter alone searches too (a value picked in the overlay).
		const byFilters = type === "people" && hasCriterion(peopleQuery);
		if (!match && !byFilters)
			return {
				...base,
				searched: false,
				chips: [],
				people: null,
				peopleFilters: filtersWithSelection(peopleFilters, params),
				activeFilters: [],
				peoplePaging: null,
				articles: null,
				notes: null,
			};

		const typeHref = (t: SearchType) => {
			const next = new URLSearchParams(query ? { q: query } : {});
			if (t !== "all") next.set("type", t);
			return `${event.url.pathname}?${next}`;
		};

		const peopleResult = findsPeople
			? await directoryService.search(
					directoryViewer,
					peopleQuery,
					type === "people" ? undefined : ALL_PEOPLE,
				)
			: null;

		const none = { total: 0, rows: async () => [] as StreamRow[] };
		const [articles, notes] = await Promise.all([
			match ? searchService.content(filter, query, "article") : none,
			match ? searchService.content(filter, query, "note") : none,
		]);
		const loggedIn = !!viewer;
		const section = async (
			t: "articles" | "notes",
			found: { total: number; rows: (limit: number) => Promise<StreamRow[]> },
		): Promise<SearchSection<StreamItemData> | null> => {
			if (type !== "all" && type !== t) return null;
			const limit = type === "all" ? ALL_ITEMS : TYPE_ITEMS;
			return {
				items: await toStreamCards(await found.rows(limit), { loggedIn }),
				total: found.total,
				moreHref: found.total > limit && type === "all" ? typeHref(t) : null,
			};
		};

		const counts: Record<SearchType, number> = {
			all: 0,
			people: peopleResult?.total ?? 0,
			articles: articles.total,
			notes: notes.total,
		};
		counts.all = counts.people + counts.articles + counts.notes;
		const chips: SearchChip[] = TYPES.filter(
			(t) => t !== "people" || findsPeople,
		).map((t) => ({
			type: t,
			count: counts[t],
			href: typeHref(t),
			current: t === type,
		}));

		let people: SearchViewData["people"] = null;
		let peoplePaging: SearchViewData["peoplePaging"] = null;
		if (peopleResult && (type === "all" || type === "people")) {
			const shown = directoryResults(event.url, peopleQuery, peopleResult);
			people = {
				items: shown.people,
				total: peopleResult.total,
				moreHref:
					type === "all" && peopleResult.total > ALL_PEOPLE
						? typeHref("people")
						: null,
			};
			if (type === "people")
				peoplePaging = {
					page: shown.page,
					pageCount: shown.pageCount,
					prevHref: shown.prevHref,
					nextHref: shown.nextHref,
				};
		}

		return {
			...base,
			searched: true,
			chips,
			people,
			peopleFilters: filtersWithSelection(peopleFilters, params),
			activeFilters: peopleFilters.flatMap((f) =>
				params
					.getAll(f.param)
					.filter(Boolean)
					.map((value) => ({
						label: f.options.find((o) => o.value === value)?.label ?? value,
						removeHref: filterHref(event.url, f.param, null),
					})),
			),
			peoplePaging,
			articles: await section("articles", articles),
			notes: await section("notes", notes),
		};
	},
});
