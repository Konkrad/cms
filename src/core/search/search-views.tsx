import { component$ } from "@qwik.dev/core";
import type { SearchViewData } from "~/contracts/search";
import { t } from "~/core/i18n";
import type { PageViews } from "~/core/router/page-views";
import { SearchView } from "~theme/routes/search/SearchView";

const SearchPage = component$<{ data: SearchViewData }>(({ data }) => (
	<SearchView data={data} />
));

/** Client-safe view of the search page (`search-page.ts`). */
export const searchViews: PageViews = {
	"core.search": {
		view: SearchPage,
		head: (data) => {
			const query = (data as SearchViewData).query;
			return {
				title: query
					? t("core.search.titleFor", { query })
					: t("core.search.title"),
				// Result pages are not worth indexing.
				meta: [{ name: "robots", content: "noindex, follow" }],
			};
		},
	},
};
