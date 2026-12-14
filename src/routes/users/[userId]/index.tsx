import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import type { PublicProfileViewData } from "~/contracts/users";
import { getCurrentUserData, requireAuth } from "~/core/auth/server-auth";
import { formResultsService } from "~/core/forms/form-results.service";
import { buildFormPath } from "~/core/forms/forms";
import {
	profileAccess,
	profileValuesService,
} from "~/core/forms/profile-values.service";
import { isSurveyForm } from "~/core/forms/purposes";
import { scopeUrl } from "~/core/router/scope-path";
import { scopesService } from "~/core/scopes/scopes.service";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { ownBirthPeriod } from "~/core/users/own-birth-period";
import { PROFILE_ANSWERS_PATH } from "~/core/users/profile-answers";
import { usersService } from "~/core/users/users.service";
import { PublicProfileView } from "~theme/routes/users/PublicProfileView";
import { ModuleSlot } from "../../../core/registry/ModuleSlot";

export const usePublicProfile = routeLoader$(
	async (event): Promise<PublicProfileViewData> => {
		await requireAuth(event);

		const uuid = event.params.userId.substring(0, 36);
		const user = await usersService.getPublicProfile(uuid);

		if (!user) {
			event.status(404);
			return null;
		}

		const currentUser = await getCurrentUserData(event);
		const isOwner = currentUser?.id === user.id;

		// The owner's own private details; never loaded for another viewer.
		const ownDetails = isOwner
			? await usersService.getOwnPrivateDetails(user.id)
			: null;

		const { badgesService } = await import("~/core/badges/badges.service");
		const access = await profileAccess(currentUser?.id, user.id);
		const [groups, badges, submittedFormRows, profileFields, shownResults] =
			await Promise.all([
				scopesService.listUserScopes(user.id),
				badgesService.getByUser(user.id),
				isOwner ? formResultsService.getByUser(user.id) : [],
				profileValuesService.forPerson(user.id, access),
				isOwner
					? profileValuesService.resultIdsShown(user.id)
					: new Set<string>(),
			]);

		const formatResponseValue = (value: unknown): string => {
			if (value === null || value === undefined) return "-";
			if (typeof value === "string") return value.trim() || "-";
			if (typeof value === "number" || typeof value === "boolean")
				return String(value);
			if (Array.isArray(value)) {
				const parts = value
					.map((item) => {
						if (typeof item === "string") return item.trim();
						if (typeof item === "object" && item !== null) {
							return Object.entries(item as Record<string, unknown>)
								.filter(([, v]) => v !== null && v !== undefined && v !== "")
								.map(([k, v]) => `${k}: ${String(v)}`)
								.join(", ");
						}
						return String(item);
					})
					.filter(Boolean);
				return parts.length > 0 ? parts.join("; ") : "-";
			}
			return JSON.stringify(value);
		};

		return assertNoPrivateFields(
			{
				id: user.id,
				name: user.name,
				familyName: user.familyName,
				city: user.city,
				country: user.country,
				profilePictureUrl: user.profilePictureSmallUrl,
				badges: badges.map((b) => ({ id: b.id, label: b.label })),
				communities: groups.map((g) => ({
					name: g.name,
					url: scopeUrl(g.path),
				})),
				isOwner,
				...(ownDetails
					? {
							email: ownDetails.email,
							sex: ownDetails.sex,
							...ownBirthPeriod(ownDetails.birthPeriod),
						}
					: {}),
				profileFields,
				...(isOwner ? { profileEditPath: PROFILE_ANSWERS_PATH } : {}),
				submittedForms: isOwner
					? submittedFormRows
							// Answers already shown as profile fields are not listed again.
							.filter((s) => !shownResults.has(s.id))
							.map((s) => ({
								id: s.id,
								title: s.formTitle,
								submittedAt: s.createdAt,
								path: isSurveyForm({ purpose: s.formPurpose })
									? buildFormPath({ id: s.formId, slug: s.formSlug })
									: null,
								responseEntries: Object.entries(s.answers || {}).map(
									([question, value]) => ({
										question,
										answer: formatResponseValue(value),
									}),
								),
							}))
					: undefined,
			},
			{
				// Owner only: the viewer's own email, birth period and gender (never another user's).
				allow: isOwner ? ["email", "birthPeriod", "sex"] : [],
			},
		);
	},
);

export default component$(() => {
	const data = usePublicProfile();
	const userId = data.value?.id;
	return (
		<PublicProfileView data={data.value}>
			{userId && (
				<ModuleSlot
					q:slot="sections"
					name="userPage.sections"
					props={{ userId }}
				/>
			)}
		</PublicProfileView>
	);
});
