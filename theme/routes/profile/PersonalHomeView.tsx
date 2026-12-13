import { component$, Slot } from "@qwik.dev/core";
import { Form, Link } from "@qwik.dev/router";
import type { PersonalHomeData } from "~/contracts/home";
import { formatDate, t } from "~/contracts/i18n";
import type {
	MarkAllUpdatesReadAction,
	MyThingsFilter,
} from "~/contracts/notifications";
import { MyThingCard } from "~theme/shared/MyThingCard/MyThingCard";
import { StreamCard } from "~theme/shared/StreamList/StreamList";
import { ProfileFrame } from "./ProfileFrame";

const FILTERS: MyThingsFilter[] = ["all", "action", "current", "past"];

const filterHref = (filter: MyThingsFilter, page = 1) => {
	const params = new URLSearchParams();
	if (filter !== "all") params.set("show", filter);
	if (page > 1) params.set("page", String(page));
	const query = params.toString();
	return query ? `/profile?${query}` : "/profile";
};

/**
 * The viewer's personal home: their things as cards (filtered by the loader), their latest
 * updates and news from their communities; module sections (`profile.sections`) below.
 */
export const PersonalHomeView = component$<
	PersonalHomeData & { markAllUpdatesReadAction: MarkAllUpdatesReadAction }
>(({ firstName, frame, things, updates, news, markAllUpdatesReadAction }) => {
	const labels: Record<MyThingsFilter, string> = {
		all: t("theme.home.all"),
		action: t("theme.home.needsAction"),
		current: t("theme.home.current"),
		past: t("theme.home.past"),
	};
	return (
		<ProfileFrame
			title={t("theme.home.hello", { name: firstName })}
			active="/profile"
			frame={frame}
		>
			<div class="grid gap-8 lg:grid-cols-3">
				<section
					class="space-y-4 lg:col-span-2"
					data-testid="my-things"
					aria-label={t("theme.home.myThings")}
				>
					<div class="flex flex-wrap gap-2" data-testid="my-things-filters">
						{FILTERS.map((f) => (
							<Link
								key={f}
								href={filterHref(f)}
								data-filter={f}
								aria-current={things.filter === f ? "page" : undefined}
								class={`rounded-full px-3 py-1 text-sm font-medium ${
									things.filter === f
										? "bg-primary text-white"
										: "bg-bg-muted text-text-secondary hover:bg-border"
								}`}
							>
								{labels[f]} ({things.counts[f]})
							</Link>
						))}
					</div>
					{things.things.length === 0 ? (
						<p class="rounded-lg border border-dashed border-border p-6 text-sm text-text-muted">
							{things.filter === "action"
								? t("theme.home.nothingToDo")
								: t("theme.home.nothingHere")}
						</p>
					) : (
						<div class="space-y-3">
							{things.things.map((thing) => (
								<MyThingCard key={thing.ref} thing={thing} />
							))}
						</div>
					)}
					{things.totalPages > 1 && (
						<div class="flex items-center justify-between text-sm">
							{things.page > 1 ? (
								<Link
									href={filterHref(things.filter, things.page - 1)}
									class="text-primary hover:underline"
								>
									{t("theme.home.newer")}
								</Link>
							) : (
								<span />
							)}
							<span class="text-text-muted">
								{t("theme.home.pageOf", {
									page: things.page,
									total: things.totalPages,
								})}
							</span>
							{things.page < things.totalPages ? (
								<Link
									href={filterHref(things.filter, things.page + 1)}
									class="text-primary hover:underline"
								>
									{t("theme.home.more")}
								</Link>
							) : (
								<span />
							)}
						</div>
					)}
				</section>

				<aside class="space-y-8">
					<section data-testid="personal-updates">
						<div class="mb-3 flex items-baseline justify-between gap-3">
							<h2 class="text-xl font-semibold text-text">
								{t("theme.home.updates")}
							</h2>
							{things.unreadUpdates > 0 && (
								<Form action={markAllUpdatesReadAction}>
									<button
										type="submit"
										class="text-sm text-primary hover:underline"
										data-testid="mark-updates-read"
									>
										{t("theme.home.markAllRead")}
									</button>
								</Form>
							)}
						</div>
						{updates.length === 0 ? (
							<p class="text-sm text-text-muted">{t("theme.home.noUpdates")}</p>
						) : (
							<ul class="divide-y divide-border rounded-lg border border-border bg-white">
								{updates.map((update) => (
									<li key={update.id}>
										<a
											href={update.href}
											data-testid="personal-update"
											data-unread={update.unread ? "true" : undefined}
											class="flex items-start gap-3 px-4 py-3 text-sm hover:bg-bg-muted"
										>
											<span
												aria-hidden="true"
												class={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
													update.unread ? "bg-primary" : "bg-transparent"
												}`}
											/>
											<span class="flex-1">
												<span
													class={
														update.unread
															? "font-semibold text-text"
															: "text-text-secondary"
													}
												>
													{update.text}
												</span>
												<span class="block text-xs text-text-muted">
													{formatDate(update.createdAt)}
												</span>
											</span>
										</a>
									</li>
								))}
							</ul>
						)}
					</section>

					<section class="space-y-4" data-testid="community-news">
						<h2 class="text-xl font-semibold text-text">
							{t("theme.home.fromYourCommunities")}
						</h2>
						{news.length === 0 ? (
							<p class="text-sm text-text-muted">{t("theme.home.noNews")}</p>
						) : (
							news.map((item) => (
								<StreamCard key={`${item.type}:${item.id}`} item={item} />
							))
						)}
					</section>
				</aside>
			</div>

			{/* Sections of active modules (`profile.sections`: elections, …) */}
			<Slot name="sections" />
		</ProfileFrame>
	);
});
