/**
 * Core → theme data contracts for search (#57, #149): the results page (`/search`, or
 * `/<scope>/search` to search what that scope's listings show) and the suggestions while
 * typing in the navigation. People are found only by members with a membership tier, and only
 * members with a tier are found (the member directory's rules); every field that reaches the
 * page is listed here.
 */
import type {
	DirectoryFilterData,
	DirectoryPersonData,
} from "~/contracts/directory";
import type { StreamItemData } from "~/contracts/stream";

/** What the results page shows: everything, or one type. */
export type SearchType = "all" | "people" | "articles" | "notes";

/** A piece of highlighted text: `match` pieces are the words that matched. */
export type TextSegment = { text: string; match?: true };

/** One type chip: how many results it has and its address. */
export type SearchChip = {
	type: SearchType;
	/** Results of this type (every type for "all"). */
	count: number;
	href: string;
	current: boolean;
};

/** A section of the "all" view, or the whole list of a type. */
export type SearchSection<T> = {
	items: T[];
	total: number;
	/** The type's own list, when it has more than shown. */
	moreHref: string | null;
};

/** A filter of the people list that is on, with the address without it. */
export type SearchActiveFilter = {
	label: string;
	removeHref: string;
};

export type SearchViewData = {
	/** The query as typed (empty before the first search). */
	query: string;
	/** Where the search form sends the query (this page). */
	action: string;
	/** Shorter queries are not searched. */
	minLength: number;
	/** The scope searched, when not the whole site. */
	scopeName: string | null;
	type: SearchType;
	/** Something was searched: a query long enough, or a filter on the people list. */
	searched: boolean;
	/** Empty before the first search; no people chip for viewers who may not find people. */
	chips: SearchChip[];
	/** Matching people (null: the viewer may not find people, or another type is shown). */
	people: SearchSection<DirectoryPersonData> | null;
	/** The member directory's filters, on the people list. */
	peopleFilters: DirectoryFilterData[];
	/** Directory filters that are on, as chips to remove. */
	activeFilters: SearchActiveFilter[];
	/** Paging of the people list. */
	peoplePaging: {
		page: number;
		pageCount: number;
		prevHref: string | null;
		nextHref: string | null;
	} | null;
	articles: SearchSection<StreamItemData> | null;
	notes: SearchSection<StreamItemData> | null;
};

/** A person suggested while typing. */
export type SearchSuggestionPerson = {
	id: string;
	name: TextSegment[];
	/** Role and place. */
	line: string;
	pictureUrl: string | null;
	url: string;
};

/** An article or a note suggested while typing. */
export type SearchSuggestionItem = {
	type: "article" | "note";
	/** An article's title, or the matching words of a note. */
	text: TextSegment[];
	url: string;
};

/**
 * A facet of people in the search overlay ("Universities", "Year", "Location"): a filter of
 * the member directory. Picking one lists its values matching the query.
 */
export type SearchFacet = {
	/** The directory's query parameter (`v.university`, `country`). */
	param: string;
	title: string;
};

/** A value of the picked facet, with how many members have it. */
export type SearchFacetValue = {
	label: string;
	count?: number;
	/** The search page listing the members with this value. */
	url: string;
};

/** Suggestions in the search overlay, from `~/core/search/useSearchSuggestions`. */
export type SearchSuggestions = {
	query: string;
	/** The types the viewer may pick (no people for viewers who may not find people). */
	types: Exclude<SearchType, "all">[];
	/** Facets of people (only for viewers who may find people). */
	facets: SearchFacet[];
	people: SearchSuggestionPerson[];
	items: SearchSuggestionItem[];
	/** Values of the picked facet. */
	values: SearchFacetValue[];
	/** The results page for the query and the picked type. */
	allUrl: string;
};
