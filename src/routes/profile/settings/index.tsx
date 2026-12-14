import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import type { ProfileSettingsData } from "~/contracts/home";
import { getCurrentUserData, requireAuth } from "~/core/auth/server-auth";
import { formResultsService } from "~/core/forms/form-results.service";
import { buildFormPath } from "~/core/forms/forms";
import { profileValuesService } from "~/core/forms/profile-values.service";
import { isSurveyForm } from "~/core/forms/purposes";
import { formatCountry, t } from "~/core/i18n";
import { deriveThumbnailKey, publicImageUrlFromKey } from "~/core/media/images";
import { listNotificationSettings } from "~/core/notifications/preferences";
import { requirements } from "~/core/registry/requirements";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { ownBirthPeriod } from "~/core/users/own-birth-period";
import { PROFILE_ANSWERS_PATH } from "~/core/users/profile-answers";
import { ProfileSettingsView } from "~theme/routes/profile/ProfileSettingsView";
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
};

/**
 * The viewer's settings: their profile (picture, name, location, profile fields; what
 * members see on their profile page), their private details, submitted forms, the modules'
 * settings and which notifications they get.
 */
export const useProfileSettings = routeLoader$(
	async (event): Promise<ProfileSettingsData> => {
		await requireAuth(event);
		const user = await getCurrentUserData(event);
		if (!user) throw event.redirect(302, "/login");

		const [
			submittedForms,
			notificationSettings,
			profileFields,
			shownResults,
			answerSteps,
		] = await Promise.all([
			formResultsService.getByUser(user.id),
			listNotificationSettings(user.id),
			profileValuesService.forPerson(user.id, "own"),
			profileValuesService.resultIdsShown(user.id),
			requirements.settings(user, ["core.onboarding"]),
		]);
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
				profileFields,
				profileEditPath: answerSteps.length ? PROFILE_ANSWERS_PATH : null,
				email: user.email ?? null,
				...ownBirthPeriod(user.birthPeriod),
				sex: user.sex ?? null,
				notificationSettings,
				// Answers shown above as profile fields are not listed again.
				submittedForms: submittedForms
					.filter((s) => !shownResults.has(s.id))
					.map((s) => ({
						id: s.id,
						title: s.formTitle,
						submittedAt: s.createdAt,
						path: isSurveyForm({ purpose: s.formPurpose })
							? buildFormPath({ id: s.formId, slug: s.formSlug })
							: null,
					})),
			},
			{
				// The viewer's OWN settings: their login email, birth period and gender are theirs to see.
				allow: ["email", "birthPeriod", "sex"],
			},
		);
	},
);

export default component$(() => {
	const data = useProfileSettings();
	return (
		<ProfileSettingsView
			{...data.value}
			updateNameAction={useUpdateName()}
			updateLocationAction={useUpdateLocation()}
			updatePictureAction={useUpdatePicture()}
			updateDetailsAction={useUpdateDetails()}
			setNotificationPreferenceAction={useSetNotificationPreference()}
		>
			<ModuleSlot q:slot="settings" name="profile.settings" props={{}} />
		</ProfileSettingsView>
	);
});

export const head: DocumentHead = { title: t("core.profile.settingsTitle") };
