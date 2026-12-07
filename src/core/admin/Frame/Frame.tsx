import { component$, Slot } from "@qwik.dev/core";
import { Link, useNavigate } from "@qwik.dev/router";
import { t } from "~/core/i18n";

/**
 * The parts every admin page is built from (`.claude/skills/admin-ui/SKILL.md`): one header,
 * one tab style, one filter row. The admin layout adds the top bar and the breadcrumbs.
 */

interface PageHeaderProps {
	title: string;
	/** One line under the title: what the page is for, or an item's date and status. */
	intro?: string;
}

/** Title, one line of intro, and the page's actions on the right (main button last). */
export const PageHeader = component$<PageHeaderProps>(({ title, intro }) => (
	<div
		class="mb-5 flex flex-wrap items-end justify-between gap-3"
		data-testid="page-header"
	>
		<div class="min-w-0 flex-1 basis-80">
			<h1 class="text-2xl font-bold text-gray-900">{title}</h1>
			{intro && <p class="mt-1 text-sm text-gray-600">{intro}</p>}
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<Slot name="actions" />
		</div>
	</div>
));

export interface AdminTab {
	href: string;
	label: string;
	active: boolean;
}

/** The one tab style: directly under the header, left-aligned. */
export const AdminTabs = component$<{ tabs: AdminTab[] }>(({ tabs }) => (
	<nav
		aria-label={t("admin.frame.tabs")}
		class="-mt-1 mb-5 flex flex-wrap gap-1 border-b border-gray-200"
		data-testid="admin-tabs"
	>
		{tabs.map((tab) => (
			<Link
				key={tab.href}
				href={tab.href}
				aria-current={tab.active ? "page" : undefined}
				class={`-mb-px border-b-2 px-3 py-2.5 text-sm ${
					tab.active
						? "border-blue-600 font-semibold text-blue-700"
						: "border-transparent font-medium text-gray-600 hover:border-gray-300 hover:text-gray-900"
				}`}
			>
				{tab.label}
			</Link>
		))}
	</nav>
));

/** The row above a table: search box and drop-downs, never tab-like buttons. */
export const FilterRow = component$(() => (
	<div class="mb-4 flex flex-wrap items-center gap-2" data-testid="filter-row">
		<Slot />
	</div>
));

export interface ViewOption {
	href: string;
	label: string;
}

/**
 * A drop-down in the filter row that goes to another address: the pages of one tab ("Show:
 * Participants / Applications / …", so a tab can hold several lists without a second row of
 * tabs) or a filter kept in the address ("Kind: Event proposals").
 */
export const ViewSelect = component$<{
	options: ViewOption[];
	current: string;
	/** What the drop-down chooses (default "Show"). */
	label?: string;
	testId?: string;
}>(({ options, current, label, testId }) => {
	const navigate = useNavigate();
	return (
		<label class="flex items-center gap-2 text-sm font-medium text-gray-700">
			{label ?? t("admin.frame.show")}
			<select
				class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
				data-testid={testId ?? "view-select"}
				onChange$={(_, el) => {
					// A filter changes the list in place: the page keeps its scroll position.
					if (el.value !== current) navigate(el.value, { scroll: false });
				}}
			>
				{options.map((o) => (
					<option key={o.href} value={o.href} selected={o.href === current}>
						{o.label}
					</option>
				))}
			</select>
		</label>
	);
});
