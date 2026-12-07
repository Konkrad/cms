import { component$ } from "@qwik.dev/core";
import { type DocumentHead, Link, routeLoader$ } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button/Button";
import { StatColumns, StatTile } from "~/core/admin/StatBars/StatBars";
import { t } from "~/core/i18n";
import { notificationOutboxService } from "~/core/notifications/outbox.service";
import { pendingReviewCount } from "~/core/reviews/reviews";
import { adminUrl } from "~/core/router/scope-path";
import { handlerCallsService } from "~/core/scheduler/handler-calls.service";
import { scheduleRunsService } from "~/core/scheduler/schedule-runs.service";
import { ADMIN_ACCESS, requireScopeRole } from "~/core/scopes/access";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { statisticsService } from "~/core/statistics/statistics.service";
import { ModuleSlot } from "../../../core/registry/ModuleSlot";

/**
 * The start page of a scope's admin: what waits for the viewer (reviews; on the root, what the
 * background work could not do) and the scope's headline figures. The full counts are on the
 * Statistics page.
 */
export const useOverview = routeLoader$(async (event) => {
	const { user, scope } = await requireScopeRole(event, ADMIN_ACCESS);
	const isRoot = scope.parentId === null;
	const [overview, pendingReviews, health] = await Promise.all([
		statisticsService.overview(scope),
		pendingReviewCount(user, scope),
		isRoot
			? Promise.all([
					notificationOutboxService.listUndeliveredWithAddress(),
					scheduleRunsService.listFailing(),
					handlerCallsService.listFailing(),
				]).then(([undelivered, schedules, handlers]) => ({
					// Counts only: the rows carry addresses.
					undelivered: undelivered.length,
					failing: schedules.length + handlers.length,
				}))
			: null,
	]);
	const last12 = (buckets: { count: number | null }[]) =>
		buckets.reduce((sum, b) => sum + (b.count ?? 0), 0);
	return assertNoPrivateFields({
		isRoot,
		scopeId: scope.id,
		scopeName: scope.name,
		base: adminUrl(scope.path),
		pendingReviews,
		health,
		members: overview.members,
		newLast30Days: overview.newLast30Days,
		postsLast12Months: last12(overview.postsPerMonth),
		joinedPerMonth: overview.joinedPerMonth,
	});
});

const TodoCard = component$<{
	href: string;
	label: string;
	action: string;
	testId: string;
}>(({ href, label, action, testId }) => (
	<Link
		href={href}
		class="flex items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-amber-900 hover:bg-amber-100"
		data-testid={testId}
	>
		<span class="text-sm font-medium">{label}</span>
		<span class="text-sm underline shrink-0">{action}</span>
	</Link>
));

export default component$(() => {
	const data = useOverview();
	const d = data.value;
	const hasTodos =
		d.pendingReviews > 0 ||
		(d.health !== null && (d.health.undelivered > 0 || d.health.failing > 0));

	return (
		<div class="space-y-8">
			<div>
				<h2 class="text-2xl font-bold text-gray-900">
					{t("admin.overview.title")}
				</h2>
				<p class="text-sm text-gray-600 mt-1">
					{d.isRoot
						? t("admin.overview.introRoot")
						: t("admin.overview.intro", { scope: d.scopeName })}
				</p>
			</div>

			<section class="space-y-2" data-testid="overview-todos">
				<h3 class="text-sm font-semibold text-gray-700">
					{t("admin.overview.todo")}
				</h3>
				{d.pendingReviews > 0 && (
					<TodoCard
						href={`${d.base}/reviews`}
						label={t("admin.overview.reviewsWaiting", {
							count: d.pendingReviews,
						})}
						action={t("admin.overview.openReviews")}
						testId="overview-todo-reviews"
					/>
				)}
				{d.health && d.health.undelivered > 0 && (
					<TodoCard
						href={`${d.base}/notifications`}
						label={t("admin.overview.undelivered", {
							count: d.health.undelivered,
						})}
						action={t("admin.overview.openSystemHealth")}
						testId="overview-todo-undelivered"
					/>
				)}
				{d.health && d.health.failing > 0 && (
					<TodoCard
						href={`${d.base}/notifications`}
						label={t("admin.overview.failingJobs", {
							count: d.health.failing,
						})}
						action={t("admin.overview.openSystemHealth")}
						testId="overview-todo-jobs"
					/>
				)}
				{!hasTodos && (
					<p class="text-sm text-gray-500">{t("admin.overview.nothingToDo")}</p>
				)}
			</section>

			<section class="space-y-3">
				<div class="flex items-baseline justify-between gap-3">
					<h3 class="text-sm font-semibold text-gray-700">
						{t("admin.overview.figures")}
					</h3>
					<Link
						href={`${d.base}/statistics`}
						class="text-sm text-gray-600 hover:text-gray-900 underline"
					>
						{t("admin.overview.allStatistics")}
					</Link>
				</div>
				<div
					class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
					data-testid="overview-figures"
				>
					<StatTile
						label={t("admin.statistics.members")}
						value={d.members}
						testId="overview-members"
					/>
					<StatTile
						label={t("admin.statistics.newLast30Days")}
						value={d.newLast30Days}
					/>
					<StatTile
						label={t("admin.overview.postsLast12Months")}
						value={d.postsLast12Months}
					/>
					{/* Figures of active modules (events, …) */}
					<ModuleSlot
						name="admin.overview.widgets"
						props={{ scopeId: d.scopeId, adminBase: d.base }}
					/>
				</div>
				<StatColumns
					title={t("admin.statistics.joinedPerMonth")}
					buckets={d.joinedPerMonth}
				/>
			</section>

			<section class="space-y-3">
				<h3 class="text-sm font-semibold text-gray-700">
					{t("admin.overview.create")}
				</h3>
				<div class="flex flex-wrap gap-2">
					<Button href={`${d.base}/notes`} variant="secondary" size="sm">
						{t("admin.overview.newNote")}
					</Button>
					<Button href={`${d.base}/articles/new`} variant="secondary" size="sm">
						{t("admin.overview.newArticle")}
					</Button>
					<Button href={`${d.base}/pages/new`} variant="secondary" size="sm">
						{t("admin.overview.newPage")}
					</Button>
				</div>
			</section>
		</div>
	);
});

export const head: DocumentHead = {
	title: t("admin.overview.title"),
};
