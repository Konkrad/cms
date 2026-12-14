import { component$ } from "@qwik.dev/core";
import type { DirectoryViewData } from "~/contracts/directory";
import { t } from "~/core/i18n";
import type { PageViews } from "~/core/router/page-views";
import { DirectoryView } from "~theme/routes/directory/DirectoryView";

const DirectoryPage = component$<{ data: DirectoryViewData }>(({ data }) => (
	<DirectoryView data={data} />
));

/** Client-safe view of the member directory (`directory-page.ts`). */
export const directoryViews: PageViews = {
	"core.directory": {
		view: DirectoryPage,
		head: () => ({
			title: t("core.directory.title"),
			// Only members see it; nothing for search engines.
			meta: [{ name: "robots", content: "noindex, nofollow" }],
		}),
	},
};
