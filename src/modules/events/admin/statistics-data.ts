import type { RequestEventLoader } from "@qwik.dev/router";
import { itemUrl, MIN_GROUP_SIZE } from "~/core";
import { eventStatisticsService } from "../services/statistics";
import { requireAdminEvent } from "./event-guards";

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminEventStatistics(event: RequestEventLoader) {
	const { event: target } = await requireAdminEvent(event);
	return {
		event: {
			id: target.id,
			title: target.title,
			startDate: target.startDate,
			/** The public page, for links with a campaign channel. */
			url: await itemUrl("events:event", target),
		},
		stats: await eventStatisticsService.forEvent(target),
		minGroup: MIN_GROUP_SIZE,
	};
}

export type AdminEventStatisticsData = Awaited<
	ReturnType<typeof loadAdminEventStatistics>
>;
