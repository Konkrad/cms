import { component$, Slot } from "@qwik.dev/core";
import { useLocation } from "@qwik.dev/router";
import { AdminTabs, Button, formatDate, PageHeader, t } from "~/core/ui";
import type { AdminEventFrameData } from "./frame-data";

/**
 * One event's admin: flat tabs, no sub-pages. Overview (what needs you, then the figures),
 * Details (what the event is: content, when and where, visibility; delete), Sign-up (how people
 * sign up, then the ticket groups and products), People (organisers, applications, everyone
 * signed up and check-in), Updates, Photos (uploads open once the event has started), Costs (the
 * cost report next to the income), and Orders only when the event sells tickets. Tabs that do not apply are left out. Rules: `.claude/skills/admin-ui/SKILL.md`.
 */
export const EVENT_TABS: {
	path: string;
	label: () => string;
	onlyWhenSelling?: boolean;
}[] = [
	{ path: "overview", label: () => t("events.admin.frame.overview") },
	{ path: "details", label: () => t("events.admin.frame.details") },
	{ path: "signup", label: () => t("events.admin.frame.signup") },
	{ path: "people", label: () => t("events.admin.frame.people") },
	{ path: "updates", label: () => t("events.admin.frame.updates") },
	{ path: "photos", label: () => t("events.admin.frame.photos") },
	{ path: "costs", label: () => t("events.admin.frame.costs") },
	{
		path: "orders",
		label: () => t("events.admin.frame.orders"),
		onlyWhenSelling: true,
	},
];

const STATUS_LABEL: Record<string, () => string> = {
	draft: () => t("events.admin.frame.draft"),
	in_review: () => t("events.admin.frame.inReview"),
	published: () => t("events.admin.frame.published"),
};

/** Header and tabs around one tab's page (the camera scanner is opened from People). */
export const EventFrame = component$<{ data: AdminEventFrameData }>(
	({ data }) => {
		const location = useLocation();
		const segment =
			location.url.pathname
				.slice(data.base.length)
				.split("/")
				.filter(Boolean)[0] ?? "";
		const href = (path: string) => `${data.base}/${path}`;
		const intro = [
			formatDate(data.event.startDate, "dateTime"),
			STATUS_LABEL[data.event.status]?.() ?? data.event.status,
		].join(" · ");

		return (
			<div>
				<PageHeader title={data.event.title} intro={intro}>
					{data.publicUrl && (
						<div q:slot="actions">
							<Button href={data.publicUrl} variant="secondary">
								{t("events.admin.frame.viewOnSite")}
							</Button>
						</div>
					)}
				</PageHeader>
				<AdminTabs
					tabs={EVENT_TABS.filter(
						(tab) => !tab.onlyWhenSelling || data.sellsTickets,
					).map((tab) => ({
						href: href(tab.path),
						label: tab.label(),
						// The camera scanner belongs to People.
						active: tab.path === (segment === "scan" ? "people" : segment),
					}))}
				/>
				<Slot />
			</div>
		);
	},
);
