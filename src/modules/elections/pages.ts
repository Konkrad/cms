import type { ElectionDetailViewData } from "~/contracts/elections";
import {
	definePage,
	getRootScope,
	itemUrl,
	membershipsService,
	requireAuth,
	requireCanonicalUrl,
	scopeSourceLabels,
	scopeUrl,
	withItemUrls,
} from "~/core";
import { isElectionFor } from "./access";
import { toPublicCandidate } from "./public-election";
import { electionsService } from "./service";

export const electionsListPage = definePage({
	id: "elections.list",
	path: "/elections",
	/**
	 * The one elections page: every election open for applications or voting that is for the
	 * viewer (the organisation's, and those of the chapters they belong to), each labelled with
	 * the chapter running it. A chapter's address (`/germany/berlin/elections`) leads here.
	 */
	async load(event, { scopePath }) {
		const user = await requireAuth(event);
		if (scopeUrl(scopePath, "/elections") !== "/elections")
			throw event.redirect(301, "/elections");
		const open = [];
		for (const cycle of await electionsService.getCurrentCycles())
			if (await isElectionFor(user, cycle)) open.push(cycle);
		const root = await getRootScope();
		const sources = root
			? await scopeSourceLabels(
					root.id,
					open.map((c) => c.scopeId),
				)
			: {};
		const cycles = await withItemUrls("elections:cycle", open);
		return {
			cycles: cycles.map((c) => ({
				id: c.id,
				url: c.url,
				title: c.title,
				description: c.description,
				status: c.status as "open" | "voting",
				requiredMembershipTier: c.requiredMembershipTier,
				/** The chapter running it; null for the organisation's own. */
				source: sources[c.scopeId] ?? null,
			})),
		};
	},
});

export const electionDetailPage = definePage({
	id: "elections.detail",
	path: "/elections/:id",
	async load(event, { params, scopePath }): Promise<ElectionDetailViewData> {
		const user = await requireAuth(event);
		const [cycle, approvedApps] = await Promise.all([
			electionsService.getCycleById(params.id),
			electionsService.getApprovedApplicationsByCycle(params.id),
		]);
		if (!cycle || cycle.status === "draft") {
			throw event.redirect(302, scopeUrl(scopePath, "/elections"));
		}
		// A chapter's election is for its members only (`isElectionFor`).
		if (!(await isElectionFor(user, cycle)))
			throw event.error(404, "Not found");
		const url = await itemUrl("elections:cycle", cycle);
		requireCanonicalUrl(event, url);

		let userCanApply = cycle.status === "open";
		if (userCanApply && cycle.requiredMembershipTier) {
			userCanApply = await membershipsService.hasTier(
				user.id,
				cycle.requiredMembershipTier,
			);
		}

		const userApplications = await electionsService.getApplicationsByUser(
			user.id,
		);
		const userAppPositionIds = new Set(
			userApplications
				.filter((a) => a.cycleId === cycle.id)
				.map((a) => a.positionId),
		);

		return {
			cycle,
			url,
			applyUrl: `${url}/apply`,
			approvedApps: approvedApps.map(toPublicCandidate),
			userCanApply,
			userAppPositionIds: [...userAppPositionIds],
		};
	},
});

export const electionApplyPage = definePage({
	id: "elections.apply",
	path: "/elections/:id/apply",
	async load(event, { params, scopePath }) {
		const user = await requireAuth(event);

		const cycle = await electionsService.getCycleById(params.id);
		if (!cycle) throw event.redirect(302, scopeUrl(scopePath, "/elections"));
		if (!(await isElectionFor(user, cycle)))
			throw event.error(404, "Not found");
		const cycleUrl = await itemUrl("elections:cycle", cycle);
		if (cycle.status !== "open") throw event.redirect(302, cycleUrl);
		requireCanonicalUrl(event, `${cycleUrl}/apply`);

		const positionId = event.url.searchParams.get("positionId");
		const position = positionId
			? cycle.positions.find((p) => p.id === positionId)
			: null;
		if (!position) throw event.redirect(302, cycleUrl);

		if (cycle.requiredMembershipTier) {
			const hasAccess = await membershipsService.hasTier(
				user.id,
				cycle.requiredMembershipTier,
			);
			if (!hasAccess) throw event.redirect(302, cycleUrl);
		}

		return { cycle, cycleUrl, position, userId: user.id };
	},
});

// Declared order matters: static paths before "/elections/:id".
export const electionsPages = [
	electionsListPage,
	electionDetailPage,
	electionApplyPage,
];
