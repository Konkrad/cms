import { component$, Slot } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import { formatDate, t } from "~/contracts/i18n";
import type {
	MarkAllUpdatesReadAction,
	NotificationSetting,
	PersonalTodo,
	PersonalUpdate,
	SetNotificationPreferenceAction,
} from "~/contracts/notifications";
import type {
	UpdateDetailsAction,
	UpdateLocationAction,
	UpdateNameAction,
	UpdatePictureAction,
} from "~/contracts/profile";
import type { BirthPeriodChoice } from "~/contracts/users";
import { NotificationSettings } from "~theme/shared/NotificationSettings/NotificationSettings";
import { PersonalHome } from "~theme/shared/PersonalHome/PersonalHome";
import { PrivacyBadge } from "~theme/shared/PrivacyBadge/PrivacyBadge";
import { ProfileAvatarEdit } from "~theme/shared/ProfileAvatarEdit/ProfileAvatarEdit";
import { ProfileDetailsEdit } from "~theme/shared/ProfileDetailsEdit/ProfileDetailsEdit";
import { ProfileLocationEdit } from "~theme/shared/ProfileLocationEdit/ProfileLocationEdit";
import { ProfileNameEdit } from "~theme/shared/ProfileNameEdit/ProfileNameEdit";

interface Badge {
	id: string;
	label: string;
}

interface Community {
	name: string;
	/** Home page URL of the group, e.g. "/germany/berlin". */
	url: string;
}

interface FormEntry {
	id: string;
	title: string;
	submittedAt: string;
	path: string;
}

export interface UserProfileProps {
	name: string;
	familyName: string;
	city?: string | null;
	/** Country name in the site language; `countryCode` for the owner's location editor. */
	country?: string | null;
	countryCode?: string | null;
	profilePictureUrl?: string | null;
	badges: Badge[];
	communities: Community[];
	// Owner-only
	isOwner: boolean;
	email?: string | null;
	birthPeriod?: BirthPeriodChoice | null;
	birthPeriodOptions?: BirthPeriodChoice[];
	sex?: string | null;
	submittedForms?: FormEntry[];
	affiliationEntries?: { question: string; answer: string }[];
	affiliationEditPath?: string | null;
	/** Optional notifications the owner can mute (own profile only). */
	notificationSettings?: NotificationSetting[];
	/** What waits for the owner and what happened to their things (own profile only). */
	todos?: PersonalTodo[];
	updates?: PersonalUpdate[];
	markAllUpdatesReadAction?: MarkAllUpdatesReadAction;
	// In-place edit actions (own profile only)
	updateNameAction?: UpdateNameAction;
	updateLocationAction?: UpdateLocationAction;
	updatePictureAction?: UpdatePictureAction;
	updateDetailsAction?: UpdateDetailsAction;
	setNotificationPreferenceAction?: SetNotificationPreferenceAction;
}

// Shared treatment for every "only visible to you" section, applied
// per-section (not just once at the top) so the private/public boundary
// stays visible while scrolling.
const PRIVATE_SECTION_CLASS =
	"border-l-4 border-info-border bg-info-bg/40 rounded-r-lg pl-4 py-4";

/**
 * A profile page. Active modules' sections are projected into the named slots "sections" (public
 * area) and "settings" (the owner's private area).
 */
export const UserProfile = component$<UserProfileProps>((props) => {
	const {
		name,
		familyName,
		city,
		country,
		countryCode,
		profilePictureUrl,
		badges,
		communities,
		isOwner,
		email,
		birthPeriod,
		birthPeriodOptions,
		sex,
		submittedForms,
		affiliationEntries,
		affiliationEditPath,
		updateNameAction,
		updateLocationAction,
		updatePictureAction,
		updateDetailsAction,
		notificationSettings,
		setNotificationPreferenceAction,
		todos,
		updates,
		markAllUpdatesReadAction,
	} = props;

	const displayName = `${name} ${familyName}`.trim();
	const initials =
		`${name?.charAt(0) ?? ""}${familyName?.charAt(0) ?? ""}`.toUpperCase();

	const hasPrivateContent =
		isOwner &&
		(!!email ||
			!!birthPeriod ||
			!!sex ||
			(submittedForms && submittedForms.length > 0) ||
			(notificationSettings && notificationSettings.length > 0));

	// Editing is only offered on the owner's own profile, and only when the
	// route actually supplied the actions (PublicProfileView never does).
	const canEditInPlace =
		isOwner &&
		!!updateNameAction &&
		!!updateLocationAction &&
		!!updatePictureAction;

	return (
		<div class="container mx-auto px-4 py-8 max-w-4xl space-y-8">
			{/* Header */}
			<div class="flex flex-col sm:flex-row items-start sm:items-center gap-6">
				{canEditInPlace ? (
					<ProfileAvatarEdit
						displayName={displayName}
						profilePictureUrl={profilePictureUrl}
						initials={initials}
						updateAction={updatePictureAction!}
					/>
				) : profilePictureUrl ? (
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
					{canEditInPlace ? (
						<ProfileNameEdit
							name={name}
							familyName={familyName}
							updateAction={updateNameAction!}
						/>
					) : (
						<h1 class="text-3xl font-bold text-text-heading">{displayName}</h1>
					)}
					{canEditInPlace ? (
						<ProfileLocationEdit
							city={city}
							country={country}
							countryCode={countryCode}
							updateAction={updateLocationAction!}
						/>
					) : (
						(city || country) && (
							<p class="text-text-muted text-sm mt-1">
								{[city, country].filter(Boolean).join(", ")}
							</p>
						)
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

			{/* To do and Updates (own profile only) */}
			{isOwner && todos && updates && (
				<PersonalHome
					todos={todos}
					updates={updates}
					markAllReadAction={markAllUpdatesReadAction}
				/>
			)}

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

			{/* Relations / Affiliation */}
			{affiliationEntries && affiliationEntries.length > 0 && (
				<section>
					<div class="flex items-center justify-between mb-3">
						<h2 class="text-xl font-semibold text-text">
							{t("theme.userProfile.relationsAffiliation")}
						</h2>
						{isOwner && affiliationEditPath && (
							<Link
								href={affiliationEditPath}
								class="text-sm font-medium text-primary hover:underline"
							>
								{t("theme.userProfile.edit")}
							</Link>
						)}
					</div>
					<div class="border border-border rounded-lg p-4">
						<dl class="space-y-2">
							{affiliationEntries.map((entry) => (
								<div
									key={entry.question}
									class="grid grid-cols-1 md:grid-cols-3 gap-1"
								>
									<dt class="text-sm text-text-muted">{entry.question}</dt>
									<dd class="text-sm text-text-heading md:col-span-2 font-medium">
										{entry.answer}
									</dd>
								</div>
							))}
						</dl>
					</div>
				</section>
			)}

			{/* ── Private sections (owner only) ── */}
			{hasPrivateContent && (
				<div class="border-t-2 border-dashed border-border pt-3">
					<p class="text-xs font-medium text-text-muted uppercase tracking-widest mb-8">
						{t("theme.userProfile.onlyVisibleToYou")}
					</p>

					<div class="space-y-8">
						{/* Owner details */}
						<div
							class={`${PRIVATE_SECTION_CLASS} flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 flex-wrap`}
						>
							{email && (
								<span class="text-sm text-text-secondary">
									<span class="font-medium">
										{t("theme.userProfile.email")}
									</span>{" "}
									{email}
								</span>
							)}
							{updateDetailsAction ? (
								<ProfileDetailsEdit
									birthPeriod={birthPeriod}
									birthPeriodOptions={birthPeriodOptions ?? []}
									sex={sex}
									updateAction={updateDetailsAction}
								/>
							) : (
								<>
									{birthPeriod && (
										<span class="text-sm text-text-secondary">
											<span class="font-medium">
												{t("theme.userProfile.birthPeriod")}
											</span>{" "}
											{birthPeriod.label}
										</span>
									)}
									{sex && (
										<span class="text-sm text-text-secondary">
											<span class="font-medium">
												{t("theme.userProfile.gender")}
											</span>{" "}
											{sex}
										</span>
									)}
								</>
							)}
						</div>

						{/* Submitted Forms */}
						{submittedForms && submittedForms.length > 0 && (
							<section class={PRIVATE_SECTION_CLASS}>
								<div class="flex items-center gap-2 mb-3">
									<h2 class="text-xl font-semibold text-text">
										{t("theme.userProfile.submittedForms")}
									</h2>
									<PrivacyBadge />
								</div>
								<ul class="space-y-2">
									{submittedForms.map((submission) => (
										<li
											key={submission.id}
											class="border border-border rounded-lg p-4 bg-white"
										>
											<a
												href={submission.path}
												class="text-primary hover:underline font-medium"
											>
												{submission.title}
											</a>
											<p class="text-sm text-text-muted mt-1">
												{t("theme.userProfile.submitted", {
													submittedAt: formatDate(
														submission.submittedAt,
														"dateTime",
													),
												})}
											</p>
										</li>
									))}
								</ul>
							</section>
						)}

						{/* Settings of active modules (`profile.settings`: optional requirements) */}
						<Slot name="settings" />

						{/* Notification settings */}
						{notificationSettings &&
							notificationSettings.length > 0 &&
							setNotificationPreferenceAction && (
								<section
									id="notification-settings"
									class={PRIVATE_SECTION_CLASS}
								>
									<div class="flex items-center gap-2 mb-3">
										<h2 class="text-xl font-semibold text-text">
											{t("theme.userProfile.notifications")}
										</h2>
										<PrivacyBadge />
									</div>
									<NotificationSettings
										settings={notificationSettings}
										action={setNotificationPreferenceAction}
									/>
								</section>
							)}
					</div>
				</div>
			)}
		</div>
	);
});
