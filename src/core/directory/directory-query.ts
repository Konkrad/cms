import type {
	DirectoryFilterData,
	DirectoryPersonData,
} from "~/contracts/directory";
import { buildProfileUrl } from "~/core/users/format";
import {
	DIRECTORY_MIN_NAME,
	DIRECTORY_PAGE_SIZE,
	type DirectoryFilterGroup,
	type DirectoryPerson,
	type DirectoryQuery,
	hasCriterion,
} from "./directory.service";

/** Longest name search (anything after is ignored). */
const MAX_NAME = 100;
/** Most values per filter. */
const MAX_VALUES = 20;

/**
 * The directory query from an address (`?v.programme=cs&country=SE&q=anna&page=2`), keeping
 * only filters the viewer has (a value marked for managers is no filter for a member).
 */
export function parseDirectoryQuery(
	params: URLSearchParams,
	filters: DirectoryFilterGroup[],
	/** The address's name search (`q` on the site, `search` in the admin). */
	nameParam = "q",
): DirectoryQuery {
	const known = new Set(filters.map((f) => f.param));
	const pick = (param: string) =>
		known.has(param)
			? [...new Set(params.getAll(param).filter(Boolean))].slice(0, MAX_VALUES)
			: [];
	const values: Record<string, string[]> = {};
	const extra: Record<string, string[]> = {};
	for (const f of filters) {
		if (f.param.startsWith("v.")) values[f.param.slice(2)] = pick(f.param);
		if (f.param.startsWith("m.")) extra[f.param.slice(2)] = pick(f.param);
	}
	return {
		values,
		extra,
		country: pick("country")[0] ?? null,
		city: pick("city")[0] ?? null,
		name: (params.get(nameParam) ?? "").trim().slice(0, MAX_NAME),
		page: Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1),
	};
}

/** The filters with what is picked now, for the view. */
export function filtersWithSelection(
	filters: DirectoryFilterGroup[],
	params: URLSearchParams,
): DirectoryFilterData[] {
	return filters.map((f) => ({
		...f,
		selected: params.getAll(f.param).filter(Boolean),
	}));
}

/** The address with one filter set to a value (or removed), back on the first page. */
export function filterHref(url: URL, param: string, value: string | null) {
	const params = new URLSearchParams(url.searchParams);
	params.delete(param);
	params.delete("page");
	if (value) params.set(param, value);
	const qs = params.toString();
	return qs ? `${url.pathname}?${qs}` : url.pathname;
}

/** The page's results and paging, ready for the view. */
export function directoryResults(
	url: URL,
	query: DirectoryQuery,
	result: { people: DirectoryPerson[]; total: number },
) {
	const pageCount = Math.max(1, Math.ceil(result.total / DIRECTORY_PAGE_SIZE));
	const pageHref = (page: number) => {
		const params = new URLSearchParams(url.searchParams);
		if (page > 1) params.set("page", String(page));
		else params.delete("page");
		const qs = params.toString();
		return qs ? `${url.pathname}?${qs}` : url.pathname;
	};
	return {
		name: query.name ?? "",
		minName: DIRECTORY_MIN_NAME,
		searched: hasCriterion(query),
		people: result.people.map(
			(p): DirectoryPersonData => ({ ...p, profileUrl: buildProfileUrl(p) }),
		),
		total: result.total,
		page: query.page,
		pageCount,
		prevHref: query.page > 1 ? pageHref(query.page - 1) : null,
		nextHref: query.page < pageCount ? pageHref(query.page + 1) : null,
	};
}
