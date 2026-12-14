import type {
	SearchFacetValue,
	SearchSuggestionItem,
	SearchSuggestions,
	SearchType,
} from "~/contracts/search";
import { toStreamCards } from "~/core/content/stream-cards";
import { directoryService } from "~/core/directory/directory.service";
import {
	hasMembershipTier,
	profileValuesService,
} from "~/core/forms/profile-values.service";
import { t } from "~/core/i18n";
import type { AccessUser } from "~/core/scopes/access";
import { scopeContentFilter } from "~/core/scopes/content-filter";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { buildProfileUrl } from "~/core/users/format";
import { searchMatch, searchService } from "./search.service";

/** Suggestions of each kind. */
const PEOPLE = 4;
const ITEMS = 5;
const VALUES = 8;

export interface SuggestionOptions {
	/** Only this type ("all" or left out: every type). */
	type?: SearchType | null;
	/** A facet of people (a directory filter's parameter): list its values instead. */
	facet?: string | null;
}

/** Whether a label has a word starting with each word of the query. */
function labelMatches(label: string, query: string): boolean {
	const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	const labelWords = label.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	return words.every((w) => labelWords.some((l) => l.startsWith(w)));
}

/**
 * Suggestions in the search overlay (#149), server-only: the best matching people (only for
 * members with a tier, among members with a tier, the member directory's rules), articles and
 * notes of the whole site the viewer may see, with the matching words marked; or, with a
 * facet picked ("Year"), its values matching the query. Also says which types and facets the
 * viewer may pick: the facets only with an empty query (when the overlay opens) or a facet.
 */
export async function searchSuggestions(
	viewer: AccessUser,
	rawQuery: string,
	options: SuggestionOptions = {},
): Promise<SearchSuggestions> {
	const query = rawQuery.trim().slice(0, 200);
	const findsPeople = !!viewer && (await hasMembershipTier(viewer.id));
	const types: SearchSuggestions["types"] = findsPeople
		? ["people", "articles", "notes"]
		: ["articles", "notes"];
	const type =
		options.type && (types as string[]).includes(options.type)
			? options.type
			: "all";
	const directoryViewer = { level: "members" as const };
	// The facets are read when the overlay opens (empty query) and for a picked facet.
	const filters =
		findsPeople && (!query || options.facet)
			? await directoryService.filters(directoryViewer)
			: [];
	// Facets: the keys with a facet name on the form, and where members live.
	const facetNames = filters.length
		? await profileValuesService.facetNames()
		: {};
	const facets = filters.flatMap((f) => {
		if (f.param === "country" && f.options.length)
			return [{ param: f.param, title: t("core.search.location") }];
		const name = f.param.startsWith("v.") ? facetNames[f.param.slice(2)] : null;
		return name ? [{ param: f.param, title: name }] : [];
	});
	const urlFor = (params: Record<string, string>) =>
		`/search?${new URLSearchParams(params)}`;
	const allUrl = urlFor(
		type === "all" ? { q: query } : { q: query, type: type },
	);
	const empty = {
		query,
		types,
		facets,
		people: [],
		items: [],
		values: [],
		allUrl,
	};

	const facet = filters.find(
		(f) => f.param === options.facet && facets.some((x) => x.param === f.param),
	);
	if (facet) {
		const values: SearchFacetValue[] = facet.options
			.filter((o) => !query || labelMatches(o.label, query))
			.sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
			.slice(0, VALUES)
			.map((o) => ({
				label: o.label,
				count: o.count,
				url: urlFor({ type: "people", [facet.param]: o.value }),
			}));
		return assertNoPrivateFields({ ...empty, values });
	}
	if (!searchMatch(query)) return empty;

	const wantsPeople = findsPeople && (type === "all" || type === "people");
	const matches = wantsPeople ? searchService.people(query) : [];
	const people = (
		await directoryService.peopleInOrder(
			directoryViewer,
			matches.map((m) => m.id),
		)
	).slice(0, PEOPLE);
	const names = new Map(matches.map((m) => [m.id, m.name]));

	const filter = await scopeContentFilter(viewer);
	const [articles, notes] = await Promise.all([
		type === "all" || type === "articles"
			? searchService.content(filter, query, "article")
			: null,
		type === "all" || type === "notes"
			? searchService.content(filter, query, "note")
			: null,
	]);
	const rows = [
		...((await articles?.rows(ITEMS)) ?? []),
		...((await notes?.rows(ITEMS)) ?? []),
	];
	const cards = await toStreamCards(rows, { loggedIn: !!viewer });
	const marked = {
		article: searchService.highlights(
			"article",
			query,
			cards.filter((c) => c.type === "article").map((c) => c.id),
		),
		note: searchService.highlights(
			"note",
			query,
			cards.filter((c) => c.type === "note").map((c) => c.id),
		),
	};
	// Articles first (their titles say most), then notes, at most ITEMS together.
	const items = cards.slice(0, ITEMS).map(
		(c): SearchSuggestionItem => ({
			type: c.type,
			text: marked[c.type].get(c.id) ?? [
				{ text: c.type === "article" ? c.title : "" },
			],
			url: c.url,
		}),
	);

	return assertNoPrivateFields({
		...empty,
		items,
		people: people.map((p) => ({
			id: p.id,
			name: names.get(p.id) ?? [{ text: `${p.name} ${p.familyName}` }],
			line: p.line,
			pictureUrl: p.pictureUrl,
			url: buildProfileUrl(p),
		})),
	});
}
