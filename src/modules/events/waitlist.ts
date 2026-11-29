import { notify } from "~/core";
import { eventsService } from "./services/events";
import { participationService } from "./services/participation";

/**
 * The waitlist (#144): before ticket sales open, people can only say "maybe" on the event page
 * ("Join waitlist"). When a ticket group's sales start is reached, a schedule tells everyone
 * who said yes or maybe and has no order yet, once per event. Server-only.
 */

const DAY_MS = 86_400_000;
/** Sales that opened longer ago than this when the schedule first sees them are not announced. */
export const SALES_OPEN_WINDOW_MS = DAY_MS;

/** One run of the `waitlist-sales-open` schedule. */
export async function runSalesOpenNotices({
	now,
}: {
	now: Date;
}): Promise<Array<{ eventId: string; notified: number }>> {
	const result: Array<{ eventId: string; notified: number }> = [];
	const candidates = await eventsService.listSalesOpenCandidates(
		now,
		new Date(now.getTime() - SALES_OPEN_WINDOW_MS),
	);
	for (const event of candidates) {
		if (!(await eventsService.claimSalesOpenNotice(event.id, now))) continue;
		const to = await participationService.waitlistUserIds(event.id);
		if (to.length > 0)
			await notify("events.sales-open", { to, data: { eventId: event.id } });
		result.push({ eventId: event.id, notified: to.length });
	}
	return result;
}
