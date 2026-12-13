import type { RequestEventLoader } from "@qwik.dev/router";
import { getSubtreeIds, requireModuleAdmin } from "~/core";
import { PAGE_SIZE } from "~/core/ui";
import { listOverdueDebriefs } from "../debrief";
import { attendanceService } from "../services/attendance";
import { eventsService } from "../services/events";

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminEvents(event: RequestEventLoader) {
	const { scope, isRoot, adminBase } = await requireModuleAdmin(event, {
		module: "events",
	});
	const { url } = event;
	const search = url.searchParams.get("search")?.trim() ?? "";
	const page = Math.max(
		1,
		parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
	);
	const offset = (page - 1) * PAGE_SIZE;

	// The root lists every event; other scopes their own and their subtree's.
	const scopeIds = isRoot ? null : await getSubtreeIds(scope.id);
	const { total, items } = await eventsService.adminList({
		scopeIds,
		search,
		limit: PAGE_SIZE,
		offset,
	});

	// The same people as each event's People tab: everyone signed up (a ticket or a "yes"),
	// and of them who came (scanned, joined online or marked by hand); counts only.
	const now = new Date().toISOString();
	const eventsWithPeople = await Promise.all(
		items.map(async (e) => {
			const people = await attendanceService.signedUp(e.id);
			return {
				...e,
				ended: e.endDate < now,
				signedUp: people.length,
				came: people.filter((p) => p.cameVia).length,
			};
		}),
	);

	// Debriefs asked for a week ago or more and still missing (spec 5.2); nothing is blocked.
	const overdueDebriefs = (await listOverdueDebriefs(scopeIds)).map((e) => ({
		id: e.id,
		title: e.title,
		endDate: e.endDate,
		debriefRequestedAt: e.debriefRequestedAt,
	}));

	return {
		events: eventsWithPeople,
		overdueDebriefs,
		total,
		page,
		pageSize: PAGE_SIZE,
		search,
		isRoot,
		adminBase,
	};
}

export type AdminEventsData = Awaited<ReturnType<typeof loadAdminEvents>>;
