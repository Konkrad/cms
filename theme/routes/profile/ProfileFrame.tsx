import { component$, Slot } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import type { ProfileFrameData } from "~/contracts/home";
import { t } from "~/contracts/i18n";

/**
 * The frame of the viewer's own pages, the same on each so nothing moves between them: the
 * heading, one tab per page (home, the modules' pages such as "My tickets", settings) and a
 * link to their profile page as members see it.
 */
export const ProfileFrame = component$<{
	title: string;
	/** The current page's URL (its tab is highlighted). */
	active: string;
	frame: ProfileFrameData;
}>(({ title, active, frame }) => {
	const tabs = [
		{ label: t("theme.home.myHome"), url: "/profile" },
		...frame.moduleTabs,
		{ label: t("theme.home.settings"), url: "/profile/settings" },
	];
	return (
		<div class="container mx-auto max-w-6xl space-y-6 px-4 py-8">
			<h1 class="text-3xl font-bold text-text-heading">{title}</h1>
			<nav
				class="flex flex-wrap items-center justify-between gap-3 border-b border-border"
				data-testid="profile-nav"
			>
				<div class="flex gap-1">
					{tabs.map((tab) => (
						<Link
							key={tab.url}
							href={tab.url}
							aria-current={tab.url === active ? "page" : undefined}
							class={`border-b-2 px-3 py-2 text-sm font-medium ${
								tab.url === active
									? "border-primary text-primary"
									: "border-transparent text-text-secondary hover:text-text"
							}`}
						>
							{tab.label}
						</Link>
					))}
				</div>
				<Link
					href={frame.profilePageUrl}
					class="text-sm text-primary hover:underline"
					data-testid="profile-page-link"
				>
					{t("theme.home.viewProfileAsMembers")}
				</Link>
			</nav>
			<Slot />
		</div>
	);
});
