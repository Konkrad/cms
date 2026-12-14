import { $, component$, Slot, useSignal } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import { t } from "~/contracts/i18n";
import type { JoinScopeAction, ScopeViewData } from "~/contracts/scopes";
import { FeatureGrid } from "~theme/blocks/FeatureBlock/FeatureGrid";
import { ImageTile } from "~theme/blocks/FeatureBlock/ImageTile";
import { LocalRepTile } from "~theme/blocks/FeatureBlock/LocalRepTile";
import { ParticipantsTile } from "~theme/blocks/FeatureBlock/ParticipantsTile";
import { StreamList } from "~theme/shared/StreamList/StreamList";
import { ScopeMembersModal } from "./ScopeMembersModal";

const GRID_LAYOUT = `"left-top middle right-top" "left-bottom middle right-top" "left-bottom middle right-bottom"`;
const FALLBACK =
	"https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=800";
const SECTION_TITLE = "text-2xl font-semibold text-text-heading mb-4";

/**
 * Themed view for a scope's public home page (`/germany/berlin`): a group, region or chapter.
 * On top who it is: name, the overview grid (members, pictures, contact person or joining) and
 * the Join button. Below it what happens there: active modules' sections (the "sections" slot,
 * e.g. upcoming events) and the local groups below it, beside the latest notes and articles.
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
		isLoggedIn,
		recentNews,
		image1,
		image2,
		image3,
	} = data;

	return (
		<div>
			{/* Heading */}
			<div class="max-w-[1290px] mx-auto px-4 pt-12 pb-4 text-center">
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
				<h1 class="font-semibold text-[40px] md:text-[52px] leading-[1.1] text-text-heading">
					{scope.name}
				</h1>
				{scope.description && (
					<p class="mt-4 text-text-secondary max-w-2xl mx-auto">
						{scope.description}
					</p>
				)}
				<p class="mt-3 text-sm text-text-muted">
					{t("theme.scope.memberCount", { count: memberCount })}
					{childScopes.length > 0 &&
						` · ${t("theme.scope.groupCount", { count: childScopes.length })}`}
				</p>
			</div>

			{/* Feature Grid */}
			<div class="max-w-[1290px] mx-auto px-4 py-8">
				<FeatureGrid layout={GRID_LAYOUT} gap={24}>
					<ParticipantsTile
						area="left-top"
						participants={recentMembers}
						participantCount={memberCount}
						title={t("theme.scope.communityMembers")}
						seeAllLabel={t("theme.scope.seeAllMembers")}
						onSeeAll$={$(() => {
							showMembersModal.value = true;
						})}
						emptyTitle={t("theme.scope.noMembersYet")}
						emptyBody={t("theme.scope.beTheFirstToJoin")}
						isLoggedIn={isLoggedIn}
					/>

					<ImageTile
						area="left-bottom"
						image={image1 ?? FALLBACK}
						alt={scope.name}
					/>

					<ImageTile
						area="middle"
						image={image2 ?? FALLBACK}
						alt={scope.name}
					/>

					<ImageTile
						area="right-top"
						image={image3 ?? FALLBACK}
						alt={scope.name}
					/>

					{rep ? (
						<LocalRepTile
							area="right-bottom"
							name={rep.name}
							subtitle={rep.subtitle}
							profilePictureUrl={rep.profilePictureUrl}
							profileUrl={rep.profileUrl}
						/>
					) : (
						<div
							class="bg-primary p-8 flex flex-col justify-between h-full"
							style={{ gridArea: "right-bottom" }}
						>
							<h3 class="font-semibold text-[24px] text-white">
								{t("theme.scope.joinTheCommunity")}
							</h3>
							{isMember ? (
								<p class="text-[16px] text-white/80 mt-4">
									{t("theme.scope.youAreAMember")}
								</p>
							) : (
								<Form action={joinAction} class="mt-6">
									<Button
										type="submit"
										variant="secondary"
										disabled={joinAction.isRunning}
									>
										{joinAction.isRunning
											? t("theme.scope.joining")
											: t("theme.scope.joinThisGroup")}
									</Button>
								</Form>
							)}
						</div>
					)}
				</FeatureGrid>
			</div>

			{/* Join / member status */}
			{rep && (
				<div class="max-w-[1290px] mx-auto px-4 pb-12 flex flex-col items-center gap-3">
					{isMember ? (
						<div class="bg-success-bg border border-success-border text-success px-6 py-3 font-medium">
							{t("theme.scope.youAreAMemberOf")}
						</div>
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
			)}

			{/* What happens here: events and local groups beside the news */}
			<div class="max-w-[1290px] mx-auto px-4 pt-4 pb-12 grid gap-12 lg:grid-cols-2 items-start">
				<div class="flex flex-col gap-12 min-w-0">
					{/* Sections of active modules (upcoming events, …) */}
					<Slot name="sections" />

					{/* Child scopes (e.g. the chapters of a region) */}
					{childScopes.length > 0 && (
						<section data-testid="scope-children">
							<h2 class={SECTION_TITLE}>{t("theme.scope.localGroups")}</h2>
							<ul class="grid sm:grid-cols-2 gap-x-6 bg-bg-card border border-border px-5 py-2">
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
				</div>

				<section class="min-w-0" data-testid="scope-news">
					<h2 class={SECTION_TITLE}>{t("theme.scope.newsAndUpdates")}</h2>
					{recentNews.length > 0 ? (
						<StreamList items={recentNews} />
					) : (
						<p class="text-text-muted bg-bg-card border border-dashed border-border p-5">
							{t("theme.scope.noNewsYet")}
						</p>
					)}
				</section>
			</div>

			{/* Members modal */}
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
