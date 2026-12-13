import { component$, Slot } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import type { ProfileSettingsData } from "~/contracts/home";
import { formatDate, t } from "~/contracts/i18n";
import type { SetNotificationPreferenceAction } from "~/contracts/notifications";
import type {
	UpdateDetailsAction,
	UpdateLocationAction,
	UpdateNameAction,
	UpdatePictureAction,
} from "~/contracts/profile";
import { NotificationSettings } from "~theme/shared/NotificationSettings/NotificationSettings";
import { PrivacyBadge } from "~theme/shared/PrivacyBadge/PrivacyBadge";
import { ProfileAvatarEdit } from "~theme/shared/ProfileAvatarEdit/ProfileAvatarEdit";
import { ProfileDetailsEdit } from "~theme/shared/ProfileDetailsEdit/ProfileDetailsEdit";
import { ProfileLocationEdit } from "~theme/shared/ProfileLocationEdit/ProfileLocationEdit";
import { ProfileNameEdit } from "~theme/shared/ProfileNameEdit/ProfileNameEdit";
import { ProfileFrame } from "./ProfileFrame";

// Every "only visible to you" section gets the same treatment, so the boundary stays visible.
const PRIVATE_SECTION_CLASS =
	"border-l-4 border-info-border bg-info-bg/40 rounded-r-lg pl-4 py-4";

type Props = ProfileSettingsData & {
	updateNameAction: UpdateNameAction;
	updateLocationAction: UpdateLocationAction;
	updatePictureAction: UpdatePictureAction;
	updateDetailsAction: UpdateDetailsAction;
	setNotificationPreferenceAction: SetNotificationPreferenceAction;
};

/**
 * The viewer's settings: first what members see on their profile page (edited in place), then
 * what only they see, the modules' settings (slot "settings") and their notifications.
 */
export const ProfileSettingsView = component$<Props>((props) => {
	const displayName = `${props.name} ${props.familyName}`.trim();
	const initials =
		`${props.name.charAt(0)}${props.familyName.charAt(0)}`.toUpperCase();
	return (
		<ProfileFrame
			title={t("theme.home.settings")}
			active="/profile/settings"
			frame={props.frame}
		>
			<div class="max-w-3xl space-y-8">
				{/* What members see on the profile page */}
				<section class="space-y-4" data-testid="settings-profile">
					<div>
						<h2 class="text-xl font-semibold text-text">
							{t("theme.home.yourProfile")}
						</h2>
						<p class="text-sm text-text-muted">
							{t("theme.home.yourProfileIntro")}{" "}
							<Link
								href={props.frame.profilePageUrl}
								class="text-primary hover:underline"
							>
								{t("theme.home.viewProfileAsMembers")}
							</Link>
						</p>
					</div>
					<div class="flex flex-col items-start gap-6 rounded-lg border border-border bg-white p-5 sm:flex-row sm:items-center">
						<ProfileAvatarEdit
							displayName={displayName}
							profilePictureUrl={props.profilePictureUrl}
							initials={initials}
							updateAction={props.updatePictureAction}
						/>
						<div>
							<ProfileNameEdit
								name={props.name}
								familyName={props.familyName}
								updateAction={props.updateNameAction}
							/>
							<ProfileLocationEdit
								city={props.city}
								country={props.country}
								countryCode={props.countryCode}
								updateAction={props.updateLocationAction}
							/>
						</div>
					</div>
					{props.affiliationEntries.length > 0 && (
						<div class="rounded-lg border border-border bg-white p-4">
							<div class="mb-3 flex items-center justify-between">
								<h3 class="font-semibold text-text">
									{t("theme.userProfile.relationsAffiliation")}
								</h3>
								{props.affiliationEditPath && (
									<Link
										href={props.affiliationEditPath}
										class="text-sm font-medium text-primary hover:underline"
									>
										{t("theme.userProfile.edit")}
									</Link>
								)}
							</div>
							<dl class="space-y-2">
								{props.affiliationEntries.map((entry) => (
									<div
										key={entry.question}
										class="grid grid-cols-1 gap-1 md:grid-cols-3"
									>
										<dt class="text-sm text-text-muted">{entry.question}</dt>
										<dd class="text-sm font-medium text-text-heading md:col-span-2">
											{entry.answer}
										</dd>
									</div>
								))}
							</dl>
						</div>
					)}
				</section>

				{/* Private: only the viewer sees these */}
				<div class="space-y-8 border-t-2 border-dashed border-border pt-3">
					<p class="text-xs font-medium uppercase tracking-widest text-text-muted">
						{t("theme.userProfile.onlyVisibleToYou")}
					</p>

					<div
						class={`${PRIVATE_SECTION_CLASS} flex flex-col flex-wrap gap-3 sm:flex-row sm:items-center sm:gap-6`}
						data-testid="settings-private"
					>
						{props.email && (
							<span class="text-sm text-text-secondary">
								<span class="font-medium">{t("theme.userProfile.email")}</span>{" "}
								{props.email}
							</span>
						)}
						<ProfileDetailsEdit
							birthPeriod={props.birthPeriod}
							birthPeriodOptions={props.birthPeriodOptions}
							sex={props.sex}
							updateAction={props.updateDetailsAction}
						/>
					</div>

					{props.submittedForms.length > 0 && (
						<section class={PRIVATE_SECTION_CLASS}>
							<div class="mb-3 flex items-center gap-2">
								<h2 class="text-xl font-semibold text-text">
									{t("theme.userProfile.submittedForms")}
								</h2>
								<PrivacyBadge />
							</div>
							<ul class="space-y-2">
								{props.submittedForms.map((submission) => (
									<li
										key={submission.id}
										class="rounded-lg border border-border bg-white p-4"
									>
										<a
											href={submission.path}
											class="font-medium text-primary hover:underline"
										>
											{submission.title}
										</a>
										<p class="mt-1 text-sm text-text-muted">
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

					{props.notificationSettings.length > 0 && (
						<section id="notification-settings" class={PRIVATE_SECTION_CLASS}>
							<div class="mb-3 flex items-center gap-2">
								<h2 class="text-xl font-semibold text-text">
									{t("theme.userProfile.notifications")}
								</h2>
								<PrivacyBadge />
							</div>
							<NotificationSettings
								settings={props.notificationSettings}
								action={props.setNotificationPreferenceAction}
							/>
						</section>
					)}
				</div>
			</div>
		</ProfileFrame>
	);
});
