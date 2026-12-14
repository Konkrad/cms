import { coreViews } from "~/core/content/stream-views";
import type { PageViews } from "~/core/router/page-views";
import { searchViews } from "~/core/search/search-views";
import { dealsViews } from "../../modules/deals/views";
import { electionsViews } from "../../modules/elections/views";
import { eventsViews } from "../../modules/events/views";
import { jobsViews } from "../../modules/jobs/views";
import { membershipFeesViews } from "../../modules/membership-fees/views";
import { qualificationsViews } from "../../modules/qualifications/views";

/** Page id → view for the catch-all route (client-safe: no server imports). */
export const moduleViews: PageViews = {
	...coreViews,
	...searchViews,
	...dealsViews,
	...electionsViews,
	...eventsViews,
	...jobsViews,
	...membershipFeesViews,
	...qualificationsViews,
};
