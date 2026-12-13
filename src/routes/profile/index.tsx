import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { getCurrentUserData, requireAuth } from "~/core/auth/server-auth";
import { badgesService } from "~/core/badges/badges.service";
import { formResultsService } from "~/core/forms/form-results.service";
import { buildFormPath } from "~/core/forms/forms";
import { ONBOARDING_PURPOSE } from "~/core/forms/purposes";
import { deriveThumbnailKey, publicImageUrlFromKey } from "~/core/media/images";
import { listNotificationSettings } from "~/core/notifications/preferences";
import { listUpdates } from "~/core/notifications/updates";
import { scopeUrl } from "~/core/router/scope-path";
import { scopesService } from "~/core/scopes/scopes.service";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { formatAffiliationResultJson } from "~/core/users/affiliation";
import { ownBirthPeriod } from "~/core/users/own-birth-period";
import { UserProfile } from "~theme/routes/profile/UserProfile/UserProfile";
import { useMarkAllUpdatesRead } from "../../core/notifications/profile/useMarkAllUpdatesRead";
import { useSetNotificationPreference } from "../../core/notifications/profile/useSetNotificationPreference";
import { ModuleSlot } from "../../core/registry/ModuleSlot";
import { personalTodos } from "../../core/registry/todos";
import { useUpdateDetails } from "../../core/users/profile/useUpdateDetails";
import { useUpdateLocation } from "../../core/users/profile/useUpdateLocation";
// Import via a RELATIVE path, not "~" — qwikRouter's production transform
// for re-exported routeAction$/routeLoader$ does not resolve either tsconfig
// alias, so the Rollup build fails to find the module. See useUpdateName.ts.
import { useUpdateName } from "../../core/users/profile/useUpdateName";
import { useUpdatePicture } from "../../core/users/profile/useUpdatePicture";

// Core's requirement step action, used by the `profile.settings` slot (optional requirements).
export { useSubmitRequirement } from "../../core/requirements/useSubmitRequirement";
// Re-export so Qwik City registers the actions for this route.
export {
	useUpdateName,
	useUpdateLocation,
	useUpdatePicture,
	useUpdateDetails,
	useSetNotificationPreference,
	useMarkAllUpdatesRead,
};

export const useProfile = routeLoader$(async (event) => {
	await requireAuth(event);
	const userData = await getCurrentUserData(event);

	if (!userData) {
		throw event.redirect(302, "/login");
	}

	const user = userData as any;

	const profilePictureUrl = user.profilePicture
		? publicImageUrlFromKey(
				user.profilePictureSmall ?? deriveThumbnailKey(user.profilePicture),
			)
		: null;

	const [
		submittedForms,
		badges,
		userGroups,
		notificationSettings,
		todos,
		updates,
	] = await Promise.all([
		formResultsService.getByUser(user.id),
		badgesService.getByUser(user.id),
		scopesService.listUserScopes(user.id),
		listNotificationSettings(user.id),
		personalTodos(user),
		listUpdates(user.id),
	]);

	return assertNoPrivateFields(
		{
			name: user.name as string,
			familyName: user.familyName as string,
			city: user.city ?? null,
			country: user.country ?? null,
			countryCode: user.countryCode ?? null,
			profilePictureUrl,
			badges: badges.map((b) => ({ id: b.id, label: b.label })),
			communities: userGroups.map((g) => ({
				name: g.name,
				url: scopeUrl(g.path),
			})),
			isOwner: true,
			notificationSettings,
			todos,
			updates,
			email: (user.email as string | null) ?? null,
			...ownBirthPeriod(user.birthPeriod as number | null | undefined),
			sex: user.sex ?? null,
			affiliationEntries: (() => {
				const onboarding = submittedForms.find(
					(s) => s.formPurpose === ONBOARDING_PURPOSE,
				);
				return onboarding
					? formatAffiliationResultJson(onboarding.answers || {})
					: [];
			})(),
			affiliationEditPath: (() => {
				const onboarding = submittedForms.find(
					(s) => s.formPurpose === ONBOARDING_PURPOSE,
				);
				return onboarding
					? buildFormPath({ id: onboarding.formId, slug: onboarding.formSlug })
					: null;
			})(),
			// The onboarding form's academic-path data is already shown, nicely
			// formatted, as the "Relations / Affiliation" section above (see
			// affiliationEntries) — don't also list it as a raw generic submission.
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
			// The viewer's OWN profile: their login email, birth period and gender are theirs to see.
			allow: ["email", "birthPeriod", "sex"],
		},
	);
});

export default component$(() => {
	const profile = useProfile();
	const updateNameAction = useUpdateName();
	const updateLocationAction = useUpdateLocation();
	const updatePictureAction = useUpdatePicture();
	const updateDetailsAction = useUpdateDetails();
	const setNotificationPreferenceAction = useSetNotificationPreference();
	const markAllUpdatesReadAction = useMarkAllUpdatesRead();
	return (
		<UserProfile
			{...profile.value}
			updateNameAction={updateNameAction}
			updateLocationAction={updateLocationAction}
			updatePictureAction={updatePictureAction}
			updateDetailsAction={updateDetailsAction}
			setNotificationPreferenceAction={setNotificationPreferenceAction}
			markAllUpdatesReadAction={markAllUpdatesReadAction}
		>
			<ModuleSlot q:slot="sections" name="profile.sections" props={{}} />
			<ModuleSlot q:slot="settings" name="profile.settings" props={{}} />
		</UserProfile>
	);
});
