import type { SearchViewData } from "~/contracts/search";
import { getServerSession } from "~/core/auth/server-auth";
import { toStreamCards } from "~/core/content/stream-cards";
import { definePage } from "~/core/router/pages";
import { requestContentFilter } from "~/core/scopes/content-filter";
import { SEARCH_MIN_LENGTH, searchService } from "./search.service";

/** Longest query searched (anything after is ignored). */
const MAX_QUERY_LENGTH = 200;

/**
 * The search page, served by the catch-all at `/search` and under every scope
 * (`/germany/search`): articles the viewer may see in that scope's listings (on the root: the
 * whole site, as the news archive shows it). Server-only; the view is `search-views.tsx`.
 */
export const searchPage = definePage({
	id: "core.search",
	path: "/search",
	async load(event): Promise<SearchViewData> {
		const query = (event.url.searchParams.get("q") ?? "")
			.trim()
			.slice(0, MAX_QUERY_LENGTH);
		const [filter, viewer] = await Promise.all([
			requestContentFilter(event),
			getServerSession(event),
		]);
		const rows = await searchService.articles(filter, query);
		return {
			query,
			action: event.url.pathname,
			minLength: SEARCH_MIN_LENGTH,
			scopeName: filter.scope.parentId ? filter.scope.name : null,
			items: await toStreamCards(rows, { loggedIn: !!viewer }),
		};
	},
});
