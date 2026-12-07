import { useSignal, useTask$ } from "@qwik.dev/core";
import { type RequestEventCommon, server$ } from "@qwik.dev/router";
import type { RequirementStepData } from "~/contracts/requirements";
import type { ScopeEventsData } from "~/contracts/scopes";
import type { StatisticsCompare } from "~/contracts/slots";
import {
	assertNoPrivateFields,
	currentUser,
	getSubtreeIds,
	requireActiveModule,
	requireModuleAdmin,
	requireModuleAuth,
	requirements,
	statisticsService,
} from "~/core";
import { eventsRequirements } from "./requirements";
import { eventsService } from "./services/events";
import {
	type ChapterRow,
	eventStatisticsService,
	type ScopeEventStatistics,
} from "./services/statistics";
import {
	type ProfileEventsData,
	profileEventsOf,
	scopeEventsFor,
} from "./slot-data";

const MODULE = "events";

const fetchOwnProfileEvents = server$(async function () {
	const user = await requireModuleAuth(this as RequestEventCommon, MODULE);
	return assertNoPrivateFields(await profileEventsOf(user.id));
});

const fetchUserPageEvents = server$(async function (userId: string) {
	// The public profile page is login-only; the events a user attends are public to members.
	await requireModuleAuth(this as RequestEventCommon, MODULE);
	return assertNoPrivateFields(await profileEventsOf(userId));
});

/** Upcoming and past events of a profile (`profile.sections`: own; `userPage.sections`: `userId`). */
export function useProfileEvents(userId?: string) {
	const data = useSignal<ProfileEventsData | null>(null);
	useTask$(async () => {
		data.value = userId
			? await fetchUserPageEvents(userId)
			: await fetchOwnProfileEvents();
	});
	return data;
}

const fetchScopeEvents = server$(async function (
	scopeId: string,
): Promise<ScopeEventsData> {
	requireActiveModule(this as RequestEventCommon, MODULE);
	const user = await currentUser(this as RequestEventCommon);
	return assertNoPrivateFields(await scopeEventsFor(scopeId, user));
});

/** The events section of a scope home page (`scopePage.sections`). */
export function useScopeEvents(scopeId: string) {
	const data = useSignal<ScopeEventsData | null>(null);
	useTask$(async () => {
		data.value = await fetchScopeEvents(scopeId);
	});
	return data;
}

const fetchEventSettings = server$(async function () {
	const user = await requireModuleAuth(this as RequestEventCommon, MODULE);
	const steps = await requirements.settings(
		user,
		eventsRequirements.map((r) => r.id),
	);
	// The viewer's OWN answers (food preference, photo consent), prefilled to change them.
	return assertNoPrivateFields(steps, {
		allow: ["foodPreference", "photoConsentGiven"],
	});
});

/** The events module's requirements as editable settings (`profile.settings`). */
export function useEventSettings() {
	const steps = useSignal<RequirementStepData[]>([]);
	useTask$(async () => {
		steps.value = await fetchEventSettings();
	});
	return steps;
}

const fetchOverviewEvents = server$(async function () {
	const { scope, isRoot } = await requireModuleAdmin(
		this as RequestEventCommon,
		{ module: MODULE },
	);
	// The root counts every scope's events; another scope its own subtree's.
	return {
		isRoot,
		count: await eventsService.countActiveInScopes(
			await getSubtreeIds(scope.id),
		),
	};
});

/** Event count for the overview of a scope.s admin (`admin.overview.widgets`). */
export function useOverviewEvents() {
	const data = useSignal<{ isRoot: boolean; count: number } | null>(null);
	useTask$(async () => {
		data.value = await fetchOverviewEvents();
	});
	return data;
}

const fetchScopeEventStatistics = server$(async function (
	includeBelow: boolean,
	compare: StatisticsCompare | null,
) {
	const { scope } = await requireModuleAdmin(this as RequestEventCommon, {
		module: MODULE,
	});
	const [stats, ranking] = await Promise.all([
		eventStatisticsService.forScopes(
			// This level's events only, or with every scope below (the page's switch).
			includeBelow ? await getSubtreeIds(scope.id) : [scope.id],
			scope.id,
			// Members always count with everything below (membership counts upward).
			await statisticsService.memberIds(scope),
		),
		compare
			? eventStatisticsService.ranking(
					scope.id,
					compare === "children" ? "children" : "leaves",
				)
			: null,
	]);
	return assertNoPrivateFields({ ...stats, ranking });
});

/** The events section of a scope's statistics page (`admin.statistics.sections`). */
export function useScopeEventStatistics(
	includeBelow: boolean,
	compare: StatisticsCompare | null,
) {
	const data = useSignal<
		(ScopeEventStatistics & { ranking: ChapterRow[] | null }) | null
	>(null);
	useTask$(async () => {
		data.value = await fetchScopeEventStatistics(includeBelow, compare);
	});
	return data;
}
