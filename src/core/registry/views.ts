import { coreViews } from "~/core/content/stream-views";
import { directoryViews } from "~/core/directory/directory-views";
import type { PageViews } from "~/core/router/page-views";
import { searchViews } from "~/core/search/search-views";
import { dealsViews } from "../../modules/deals/views";
import { electionsViews } from "../../modules/elections/views";
import { eventsViews } from "../../modules/events/views";
import { jobsViews } from "../../modules/jobs/views";
import { qualificationsViews } from "../../modules/qualifications/views";

/** Page id → view for the catch-all route (client-safe: no server imports). */
export const moduleViews: PageViews = {
	...coreViews,
	...searchViews,
	...directoryViews,
	...dealsViews,
	...electionsViews,
	...eventsViews,
	...jobsViews,
	...qualificationsViews,
};
