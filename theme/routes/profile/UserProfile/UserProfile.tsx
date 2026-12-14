import { component$, Slot } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import { t } from "~/contracts/i18n";
import type { ProfileFieldData } from "~/contracts/users";
import { ProfileFields } from "~theme/shared/ProfileFields/ProfileFields";

interface Badge {
	id: string;
	label: string;
}

interface Community {
	name: string;
	/** Home page URL of the group, e.g. "/germany/berlin". */
	url: string;
}

export interface UserProfileProps {
	name: string;
	familyName: string;
	city?: string | null;
	/** Country name in the site language. */
	country?: string | null;
	profilePictureUrl?: string | null;
	badges: Badge[];
	communities: Community[];
	/** The viewer's own profile: shows the link to change their answers. */
	isOwner: boolean;
	profileFields?: ProfileFieldData[];
	profileEditPath?: string | null;
}

/**
 * A person's profile page as members see it (read-only; the person edits it in their settings).
 * Active modules' sections are projected into the named slot "sections".
 */
export const UserProfile = component$<UserProfileProps>((props) => {
	const {
		name,
		familyName,
		city,
		country,
		profilePictureUrl,
		badges,
		communities,
		isOwner,
		profileFields,
		profileEditPath,
	} = props;

	const displayName = `${name} ${familyName}`.trim();
	const initials =
		`${name?.charAt(0) ?? ""}${familyName?.charAt(0) ?? ""}`.toUpperCase();

	return (
		<div class="container mx-auto px-4 py-8 max-w-4xl space-y-8">
			{/* Header */}
			<div class="flex flex-col sm:flex-row items-start sm:items-center gap-6">
				{profilePictureUrl ? (
					<img
						src={profilePictureUrl}
						alt={displayName}
						width={100}
						height={100}
						class="w-[100px] h-[100px] rounded-full object-cover border-2 border-border shadow-xs shrink-0"
					/>
				) : (
					<div class="w-[100px] h-[100px] rounded-full bg-border flex items-center justify-center border-2 border-border-strong shrink-0">
						<span class="text-text-muted font-semibold text-2xl">
							{initials}
						</span>
					</div>
				)}
				<div>
					<h1 class="text-3xl font-bold text-text-heading">{displayName}</h1>
					{(city || country) && (
						<p class="text-text-muted text-sm mt-1">
							{[city, country].filter(Boolean).join(", ")}
						</p>
					)}
					{badges.length > 0 && (
						<div class="flex flex-wrap gap-1.5 mt-2">
							{badges.map((badge) => (
								<span
									key={badge.id}
									class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-info-bg text-info border border-info-border"
								>
									{badge.label}
								</span>
							))}
						</div>
					)}
				</div>
			</div>

			{/* ── Public sections ── */}

			{/* Communities */}
			<section>
				<h2 class="text-xl font-semibold text-text mb-3">
					{t("theme.userProfile.communities")}
				</h2>
				{communities.length === 0 ? (
					<p class="text-text-muted text-sm">
						{t("theme.userProfile.notAMemberOfAny")}
					</p>
				) : (
					<ul class="flex flex-wrap gap-2">
						{communities.map((c) => (
							<li key={c.url}>
								<a
									href={c.url}
									class="px-4 py-2 rounded-full bg-bg-muted hover:bg-border transition-colors text-sm font-medium text-text"
								>
									{c.name}
								</a>
							</li>
						))}
					</ul>
				)}
			</section>

			{/* Sections of active modules (`profile.sections` / `userPage.sections`: events, …) */}
			<Slot name="sections" />

			{/* What the profile says (#147): only what the viewer may see */}
			<ProfileFields
				fields={profileFields ?? []}
				editPath={isOwner ? profileEditPath : null}
			/>
		</div>
	);
});
