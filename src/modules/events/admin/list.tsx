import { component$, Slot } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import {
	AdminTabs,
	Button,
	FilterRow,
	formatDate,
	PageHeader,
	Pagination,
	SearchBar,
	t,
	VISIBILITY_LABELS,
} from "~/core/ui";
import type { AdminEventsData } from "./list-data";

/**
 * Header and tabs of the events list and its statistics (`.claude/skills/admin-ui/SKILL.md`):
 * a list page with a Statistics tab.
 */
export const EventsListFrame = component$<{
	adminBase: string;
	tab: "list" | "statistics";
}>(({ adminBase, tab }) => (
	<div>
		<PageHeader
			title={t("events.admin.list.title")}
			intro={t("events.admin.list.intro")}
		>
			<div q:slot="actions">
				<Button href={`${adminBase}/events/new`}>
					{t("events.admin.list.createNewEvent")}
				</Button>
			</div>
		</PageHeader>
		<AdminTabs
			tabs={[
				{
					href: `${adminBase}/events`,
					label: t("events.admin.list.listTab"),
					active: tab === "list",
				},
				{
					href: `${adminBase}/events/statistics`,
					label: t("events.admin.list.statisticsTab"),
					active: tab === "statistics",
				},
			]}
		/>
		<Slot />
	</div>
));

type Props = { data: AdminEventsData };

export const AdminEventsList = component$<Props>(({ data }) => {
	const totalPages = Math.ceil(data.total / data.pageSize);

	return (
		<EventsListFrame adminBase={data.adminBase} tab="list">
			{data.overdueDebriefs.length > 0 && (
				<section
					class="mb-6 bg-amber-50 border border-amber-200 rounded-lg p-4"
					data-testid="overdue-debriefs"
				>
					<h2 class="font-semibold text-amber-900 mb-2">
						{t("events.admin.list.overdueDebriefs")}
					</h2>
					<ul class="text-sm space-y-1">
						{data.overdueDebriefs.map((e) => (
							<li key={e.id}>
								<Link
									href={`${data.adminBase}/events/${e.id}/review`}
									class="text-blue-700 hover:underline"
								>
									{e.title}
								</Link>{" "}
								<span class="text-gray-600">
									{t("events.admin.list.ended", {
										endDate: formatDate(e.endDate),
									})}
								</span>
							</li>
						))}
					</ul>
				</section>
			)}

			<FilterRow>
				<SearchBar
					value={data.search}
					placeholder={t("events.admin.list.searchByTitleOrCity")}
				/>
			</FilterRow>

			<div class="bg-white shadow-sm rounded-lg overflow-x-auto">
				<table class="min-w-full divide-y divide-gray-200">
					<thead class="bg-gray-50">
						<tr>
							<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
								{t("events.admin.list.event")}
							</th>
							<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
								{t("events.admin.list.date")}
							</th>
							<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
								{t("events.admin.list.visibility")}
							</th>
							<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
								{t("events.admin.list.participants")}
							</th>
						</tr>
					</thead>
					<tbody class="bg-white divide-y divide-gray-200">
						{data.events.map((event) => (
							<tr key={event.id}>
								<td class="px-6 py-4">
									{/* The row opens the event; viewing, editing and deleting live there. */}
									<Link
										href={`${data.adminBase}/events/${event.id}/review`}
										class="text-sm font-semibold text-blue-700 hover:underline"
									>
										{event.title}
									</Link>
									<div class="text-sm text-gray-500">{event.organizerName}</div>
								</td>
								<td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
									{formatDate(event.startDate)}
								</td>
								<td class="px-6 py-4 whitespace-nowrap">
									<span
										class={`px-2 py-1 text-xs font-semibold rounded-full ${
											event.visibility === "public"
												? "bg-green-100 text-green-800"
												: "bg-blue-100 text-blue-800"
										}`}
									>
										{VISIBILITY_LABELS[event.visibility].label}
									</span>
									{event.status !== "published" && (
										<span
											class="ml-2 px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800"
											data-event-status={event.status}
										>
											{event.status === "draft"
												? t("events.admin.list.draft")
												: t("events.admin.list.inReview")}
										</span>
									)}
								</td>
								<td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
									{event.participationCounts.yes || 0}{" "}
									{t("events.admin.list.going")}
								</td>
							</tr>
						))}
					</tbody>
				</table>
				{data.events.length === 0 && (
					<div class="text-center py-12 text-gray-500">
						{data.search
							? t("events.admin.list.noEventsMatching", { search: data.search })
							: t("events.admin.list.noEventsFound")}
					</div>
				)}
				<Pagination
					page={data.page}
					totalPages={totalPages}
					total={data.total}
					pageSize={data.pageSize}
				/>
			</div>
		</EventsListFrame>
	);
});
