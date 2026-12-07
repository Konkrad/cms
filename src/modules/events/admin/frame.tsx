import { component$, Slot } from "@qwik.dev/core";
import { useLocation } from "@qwik.dev/router";
import {
	AdminTabs,
	Button,
	FilterRow,
	formatDate,
	PageHeader,
	t,
	ViewSelect,
} from "~/core/ui";
import type { AdminEventFrameData } from "./frame-data";

interface EventTab {
	id: string;
	label: () => string;
	/** The pages of the tab, by path segment; the first one is where the tab opens. */
	views: { path: string; label: () => string; rootOnly?: boolean }[];
}

/**
 * One event's admin: five tabs (Summary first, Settings last), each holding one or more pages
 * chosen with the "Show" drop-down. Rules: `.claude/skills/admin-ui/SKILL.md`.
 */
export const EVENT_TABS: EventTab[] = [
	{
		id: "summary",
		label: () => t("events.admin.frame.summary"),
		views: [
			{ path: "review", label: () => t("events.admin.frame.status") },
			{ path: "statistics", label: () => t("events.admin.frame.statistics") },
		],
	},
	{
		id: "setup",
		label: () => t("events.admin.frame.setup"),
		views: [
			{ path: "edit", label: () => t("events.admin.frame.details") },
			{ path: "products", label: () => t("events.admin.frame.ticketTypes") },
			{ path: "photos", label: () => t("events.admin.frame.photos") },
		],
	},
	{
		id: "people",
		label: () => t("events.admin.frame.people"),
		views: [
			{
				path: "participation",
				label: () => t("events.admin.frame.participants"),
			},
			{
				path: "applications",
				label: () => t("events.admin.frame.applications"),
			},
			{ path: "attendance", label: () => t("events.admin.frame.checkIn") },
			{ path: "who-came", label: () => t("events.admin.frame.whoCame") },
			{ path: "updates", label: () => t("events.admin.frame.updates") },
		],
	},
	{
		id: "sales",
		label: () => t("events.admin.frame.sales"),
		views: [
			{ path: "tickets", label: () => t("events.admin.frame.tickets") },
			{ path: "transactions", label: () => t("events.admin.frame.orders") },
			{
				path: "comp-tickets",
				label: () => t("events.admin.frame.freeTickets"),
				rootOnly: true,
			},
		],
	},
	{
		id: "settings",
		label: () => t("events.admin.frame.settings"),
		views: [
			{ path: "organizers", label: () => t("events.admin.frame.settings") },
		],
	},
];

const STATUS_LABEL: Record<string, () => string> = {
	draft: () => t("events.admin.frame.draft"),
	in_review: () => t("events.admin.frame.inReview"),
	published: () => t("events.admin.frame.published"),
};

/** Header, tabs and (where a tab has several pages) the "Show" drop-down around a page. */
export const EventFrame = component$<{ data: AdminEventFrameData }>(
	({ data }) => {
		const location = useLocation();
		const segment =
			location.url.pathname
				.slice(data.base.length)
				.split("/")
				.filter(Boolean)[0] ?? "";
		const visible = EVENT_TABS.map((tab) => ({
			...tab,
			views: tab.views.filter((v) => !v.rootOnly || data.canCompTickets),
		}));
		const current = visible.find((tab) =>
			tab.views.some((v) => v.path === segment),
		);
		const href = (path: string) => `${data.base}/${path}`;
		const intro = [
			formatDate(data.event.startDate, "dateTime"),
			STATUS_LABEL[data.event.status]?.() ?? data.event.status,
		].join(" · ");

		return (
			<div>
				<PageHeader title={data.event.title} intro={intro}>
					<div q:slot="actions" class="flex flex-wrap gap-2">
						{data.publicUrl && (
							<Button href={data.publicUrl} variant="secondary" size="sm">
								{t("events.admin.frame.viewOnSite")}
							</Button>
						)}
						<Button href={href("scan")} variant="secondary" size="sm">
							{t("events.admin.frame.scanTickets")}
						</Button>
					</div>
				</PageHeader>
				<AdminTabs
					tabs={visible.map((tab) => ({
						href: href(tab.views[0].path),
						label: tab.label(),
						active: tab === current,
					}))}
				/>
				{current && current.views.length > 1 && (
					<FilterRow>
						<ViewSelect
							current={href(segment)}
							options={current.views.map((v) => ({
								href: href(v.path),
								label: v.label(),
							}))}
						/>
					</FilterRow>
				)}
				<Slot />
			</div>
		);
	},
);
