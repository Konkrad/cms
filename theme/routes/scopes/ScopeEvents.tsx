import { component$ } from "@qwik.dev/core";
import { formatDate, t } from "~/contracts/i18n";
import type { ScopeEventsData } from "~/contracts/scopes";

/**
 * The events section of a scope home page (events module, `scopePage.sections` slot): the
 * next events as a list with their day, time and place, and how many took place so far.
 */
export const ScopeEvents = component$<{ data: ScopeEventsData }>(
	({ data: { upcomingEvents, pastEventCount } }) => (
		<section data-testid="scope-events">
			<h2 class="text-2xl font-semibold text-text-heading mb-4">
				{t("theme.scope.upcomingCommunityEvents")}
			</h2>
			{upcomingEvents.length > 0 ? (
				<ul class="flex flex-col gap-3">
					{upcomingEvents.map((e) => {
						const location =
							e.city ||
							e.address ||
							(e.locationType === "online"
								? t("theme.scope.online")
								: t("theme.scope.tba"));
						return (
							<li key={e.id}>
								<a
									href={e.url}
									class="group flex items-stretch bg-bg-card border border-border hover:border-border-strong transition-colors"
								>
									<span class="w-20 shrink-0 flex flex-col items-center justify-center bg-primary text-white py-3">
										<span class="text-xs uppercase tracking-wide">
											{formatDate(e.startDate, { month: "short" })}
										</span>
										<span class="text-2xl font-semibold leading-none">
											{formatDate(e.startDate, { day: "numeric" })}
										</span>
									</span>
									<span class="flex-1 min-w-0 px-4 py-3">
										<span class="block font-semibold text-text-heading group-hover:text-primary truncate">
											{e.title}
										</span>
										<span class="block text-sm text-text-secondary">
											{formatDate(e.startDate, { weekday: "long" })}
											{" · "}
											{formatDate(e.startDate, "time")}
											{" · "}
											{location}
										</span>
										{e.source && (
											<span class="block text-xs text-text-muted mt-0.5">
												{e.source}
											</span>
										)}
									</span>
									{e.image1 && (
										<span class="hidden sm:block relative w-32 shrink-0">
											<img
												src={e.image1}
												alt=""
												width={128}
												height={88}
												class="absolute inset-0 w-full h-full object-cover"
											/>
										</span>
									)}
								</a>
							</li>
						);
					})}
				</ul>
			) : (
				<p class="text-text-muted bg-bg-card border border-dashed border-border p-5">
					{t("theme.scope.noUpcomingEvents")}
				</p>
			)}
			{pastEventCount > 0 && (
				<p class="mt-3 text-sm text-text-secondary">
					{t("theme.scope.meetUpsAndCounting", { count: pastEventCount })}
				</p>
			)}
		</section>
	),
);
