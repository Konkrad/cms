import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import type { ProfileSettingsData } from "~/contracts/home";
import { getCurrentUserData, requireAuth } from "~/core/auth/server-auth";
import { formResultsService } from "~/core/forms/form-results.service";
import { buildFormPath } from "~/core/forms/forms";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import { formatCountry, t } from "~/core/i18n";
import { deriveThumbnailKey, publicImageUrlFromKey } from "~/core/media/images";
import { newsletterService } from "~/core/newsletter/newsletter.service";
import { NewsletterSettings } from "~/core/newsletter/profile/NewsletterSettings";
import { listNotificationSettings } from "~/core/notifications/preferences";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { formatAffiliationResultJson } from "~/core/users/affiliation";
import { ownBirthPeriod } from "~/core/users/own-birth-period";
import { ProfileSettingsView } from "~theme/routes/profile/ProfileSettingsView";
import { useSetNewsletterSubscription } from "../../../core/newsletter/profile/useSetNewsletterSubscription";
import { useSetNotificationPreference } from "../../../core/notifications/profile/useSetNotificationPreference";
import { ModuleSlot } from "../../../core/registry/ModuleSlot";
import { profileFrame } from "../../../core/registry/profile-frame";
import { useUpdateDetails } from "../../../core/users/profile/useUpdateDetails";
import { useUpdateLocation } from "../../../core/users/profile/useUpdateLocation";
// Import via a RELATIVE path, not "~": qwikRouter's production transform for re-exported
// routeAction$/routeLoader$ does not resolve the tsconfig aliases (see useUpdateName.ts).
import { useUpdateName } from "../../../core/users/profile/useUpdateName";
import { useUpdatePicture } from "../../../core/users/profile/useUpdatePicture";

// Core's requirement step action, used by the `profile.settings` slot (optional requirements).
export { useSubmitRequirement } from "../../../core/requirements/useSubmitRequirement";
// Re-export so Qwik City registers the actions for this route.
export {
	useUpdateName,
	useUpdateLocation,
	useUpdatePicture,
	useUpdateDetails,
	useSetNotificationPreference,
	useSetNewsletterSubscription,
};

/**
 * The viewer's settings: their profile (picture, name, location, affiliation; what
 * members see on their profile page), their private details, submitted forms, the modules'
 * settings and which notifications they get.
 */
export const useProfileSettings = routeLoader$(
	async (event): Promise<ProfileSettingsData> => {
		await requireAuth(event);
		const user = await getCurrentUserData(event);
		if (!user) throw event.redirect(302, "/login");

		const [submittedForms, notificationSettings] = await Promise.all([
			formResultsService.getByUser(user.id),
			listNotificationSettings(user.id),
		]);
		const onboarding = submittedForms.find(
			(s) => s.formPurpose === ONBOARDING_PURPOSE,
		);
		return assertNoPrivateFields(
			{
				name: user.name ?? "",
				familyName: user.familyName ?? "",
				city: user.city ?? null,
				country: user.countryCode ? formatCountry(user.countryCode) : null,
				countryCode: user.countryCode ?? null,
				profilePictureUrl: user.profilePicture
					? publicImageUrlFromKey(
							user.profilePictureSmall ??
								deriveThumbnailKey(user.profilePicture),
						)
					: null,
				frame: profileFrame(user),
				affiliationEntries: onboarding
					? formatAffiliationResultJson(onboarding.answers || {})
					: [],
				affiliationEditPath: onboarding
					? buildFormPath({ id: onboarding.formId, slug: onboarding.formSlug })
					: null,
				email: user.email ?? null,
				...ownBirthPeriod(user.birthPeriod),
				sex: user.sex ?? null,
				notificationSettings,
				// The onboarding answers are shown above as the affiliation, not as a raw submission.
				submittedForms: submittedForms
					.filter((s) => s.formPurpose !== ONBOARDING_PURPOSE)
					.map((s) => ({
						id: s.id,
						title: s.formTitle,
						submittedAt: s.createdAt,
						path: buildFormPath({ id: s.formId, slug: s.formSlug }),
					})),
			},
			{
				// The viewer's OWN settings: their login email, birth period and gender are theirs to see.
				allow: ["email", "birthPeriod", "sex"],
			},
		);
	},
);

/** The viewer's newsletter opt-in (#40); null while no newsletter platform is configured. */
export const useNewsletterSubscription = routeLoader$(async (event) => {
	const user = await requireAuth(event);
	if (!(await newsletterService.enabled())) return null;
	return { subscribed: await newsletterService.isSubscribed(user.id) };
});

export default component$(() => {
	const data = useProfileSettings();
	const newsletter = useNewsletterSubscription();
	const setNewsletter = useSetNewsletterSubscription();
	return (
		<ProfileSettingsView
			{...data.value}
			updateNameAction={useUpdateName()}
			updateLocationAction={useUpdateLocation()}
			updatePictureAction={useUpdatePicture()}
			updateDetailsAction={useUpdateDetails()}
			setNotificationPreferenceAction={useSetNotificationPreference()}
		>
			{newsletter.value && (
				<NewsletterSettings
					q:slot="settings"
					subscribed={newsletter.value.subscribed}
					action={setNewsletter}
				/>
			)}
			<ModuleSlot q:slot="settings" name="profile.settings" props={{}} />
		</ProfileSettingsView>
	);
});

export const head: DocumentHead = { title: t("core.profile.settingsTitle") };
