import { $, component$, Slot, useSignal } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import { Avatar } from "~/components/ui";
import { Button } from "~/components/ui/Button";
import { t } from "~/contracts/i18n";
import type { JoinScopeAction, ScopeViewData } from "~/contracts/scopes";
import { PeopleCard } from "~theme/shared/PeopleCard/PeopleCard";
import { StreamList } from "~theme/shared/StreamList/StreamList";
import { ScopeMembersModal } from "./ScopeMembersModal";

const SECTION_TITLE = "text-2xl font-semibold text-text-heading mb-4";
const SIDE_TITLE =
	"text-sm font-semibold uppercase tracking-wide text-text-muted mb-3";

/**
 * Themed view for a scope's public home page (`/germany/berlin`): a group, region or chapter.
 * A header says what the community is and lets people join; the main column holds what
 * happens there (active modules' sections in the "sections" slot, e.g. upcoming events, then
 * the latest notes and articles); the side column who is part of it (contact person, members,
 * the local groups below it).
 */
export const ScopeView = component$<{
	data: ScopeViewData;
	joinAction: JoinScopeAction;
}>(({ data, joinAction }) => {
	const showMembersModal = useSignal(false);
	const {
		scope,
		parents,
		childScopes,
		memberCount,
		recentMembers,
		rep,
		isMember,
		recentNews,
	} = data;
	const images = [data.image2, data.image1, data.image3].filter(
		(i): i is string => !!i,
	);

	return (
		<div class="bg-bg">
			{/* ── Header ── */}
			<header class="bg-bg-card border-b border-border">
				{images.length > 0 && (
					<div
						class={`max-w-6xl mx-auto md:px-4 md:pt-6 grid gap-2 ${images.length === 1 ? "grid-cols-1" : images.length === 2 ? "md:grid-cols-2" : "md:grid-cols-[2fr_1fr_1fr]"}`}
						data-testid="scope-images"
					>
						{images.map((src, i) => (
							<img
								key={src}
								src={src}
								alt={i === 0 ? scope.name : ""}
								width={960}
								height={540}
								class={`w-full h-48 md:h-72 object-cover ${i > 0 ? "hidden md:block" : ""}`}
							/>
						))}
					</div>
				)}
				<div class="max-w-6xl mx-auto px-4 py-8 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
					<div class="min-w-0">
						{parents.length > 0 && (
							<nav
								aria-label={t("theme.scope.breadcrumb")}
								class="text-sm text-text-muted mb-2"
							>
								{parents.map((p, i) => (
									<span key={p.url}>
										{i > 0 && " / "}
										<a href={p.url} class="hover:underline">
											{p.name}
										</a>
									</span>
								))}
							</nav>
						)}
						<h1 class="font-semibold text-[34px] md:text-[48px] leading-[1.1] text-text-heading">
							{scope.name}
						</h1>
						{scope.description && (
							<p class="mt-3 text-text-secondary max-w-2xl">
								{scope.description}
							</p>
						)}
						<p class="mt-3 text-sm text-text-muted">
							{t("theme.scope.memberCount", { count: memberCount })}
							{childScopes.length > 0 &&
								` · ${t("theme.scope.groupCount", { count: childScopes.length })}`}
						</p>
					</div>
					<div class="shrink-0 flex flex-col items-start md:items-end gap-2">
						{isMember ? (
							<span
								class="bg-success-bg border border-success-border text-success px-4 py-2 text-sm font-medium"
								data-testid="scope-member-badge"
							>
								{t("theme.scope.youAreAMemberOf")}
							</span>
						) : (
							<Form action={joinAction}>
								<Button type="submit" size="lg" disabled={joinAction.isRunning}>
									{joinAction.isRunning
										? t("theme.scope.joining")
										: t("theme.scope.joinThisGroup")}
								</Button>
							</Form>
						)}
						{joinAction.value?.error && (
							<p class="text-error text-sm">{joinAction.value.error}</p>
						)}
					</div>
				</div>
			</header>

			<div class="max-w-6xl mx-auto px-4 py-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
				{/* ── Main column: what happens here ── */}
				<main class="flex flex-col gap-10 min-w-0">
					{/* Sections of active modules (upcoming events, …) */}
					<Slot name="sections" />

					<section data-testid="scope-news">
						<h2 class={SECTION_TITLE}>{t("theme.scope.newsAndUpdates")}</h2>
						{recentNews.length > 0 ? (
							<StreamList items={recentNews} />
						) : (
							<p class="text-text-muted bg-bg-card border border-dashed border-border p-5">
								{t("theme.scope.noNewsYet")}
							</p>
						)}
					</section>
				</main>

				{/* ── Side column: who is part of it ── */}
				<aside class="flex flex-col gap-4">
					{rep && (
						<section class="bg-bg-card border border-border p-5">
							<h2 class={SIDE_TITLE}>{t("theme.scope.yourContact")}</h2>
							<a
								href={rep.profileUrl}
								class="flex items-center gap-3 group"
								data-testid="scope-rep"
							>
								<Avatar src={rep.profilePictureUrl} name={rep.name} size="md" />
								<span class="min-w-0">
									<span class="block font-medium text-text-heading group-hover:text-primary group-hover:underline truncate">
										{rep.name}
									</span>
									<span class="block text-sm text-text-muted truncate">
										{rep.subtitle}
									</span>
								</span>
							</a>
						</section>
					)}

					<PeopleCard
						title={t("theme.scope.members")}
						people={recentMembers}
						count={memberCount}
						countLabel={t("theme.scope.memberCount", { count: memberCount })}
						emptyLabel={t("theme.scope.beTheFirstToJoin")}
						seeAllLabel={t("theme.scope.seeAllMembers")}
						onSeeAll$={$(() => {
							showMembersModal.value = true;
						})}
						testId="scope-members"
					/>

					{/* Child scopes (e.g. the chapters of a region) */}
					{childScopes.length > 0 && (
						<section
							class="bg-bg-card border border-border p-5"
							data-testid="scope-children"
						>
							<h2 class={SIDE_TITLE}>{t("theme.scope.localGroups")}</h2>
							<ul class="flex flex-col divide-y divide-border">
								{childScopes.map((child) => (
									<li key={child.id}>
										<a
											href={child.url}
											class="flex items-center gap-3 py-2 group"
										>
											{child.imageUrl ? (
												<img
													src={child.imageUrl}
													alt=""
													width={40}
													height={40}
													class="w-10 h-10 object-cover shrink-0"
												/>
											) : (
												<span class="w-10 h-10 bg-bg-muted shrink-0" />
											)}
											<span class="min-w-0">
												<span class="block font-medium text-text-heading group-hover:text-primary truncate">
													{child.name}
												</span>
												<span class="block text-xs text-text-muted">
													{t("theme.scope.memberCount", {
														count: child.memberCount,
													})}
												</span>
											</span>
										</a>
									</li>
								))}
							</ul>
						</section>
					)}
				</aside>
			</div>

			{showMembersModal.value && (
				<ScopeMembersModal
					scopeName={scope.name}
					onClose$={$(() => {
						showMembersModal.value = false;
					})}
				/>
			)}
		</div>
	);
});
