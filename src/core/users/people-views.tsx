import { component$ } from "@qwik.dev/core";
import type { PeopleViewData } from "~/contracts/people";
import { t } from "~/core/i18n";
import type { PageViews } from "~/core/router/page-views";
import { PeopleView } from "~theme/routes/people/PeopleView";

const PeoplePage = component$<{ data: PeopleViewData }>(({ data }) => (
	<PeopleView data={data} />
));

/** Client-safe view of the people search (`people-page.ts`). */
export const peopleViews: PageViews = {
	"core.people": {
		view: PeoplePage,
		head: () => ({
			title: t("core.people.title"),
			meta: [{ name: "robots", content: "noindex, nofollow" }],
		}),
	},
};
