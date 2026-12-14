import { component$ } from "@qwik.dev/core";
import { type DocumentHead, routeLoader$ } from "@qwik.dev/router";
import type { ProfileAnswersViewData } from "~/contracts/onboarding";
import { requireAuth } from "~/core/auth/server-auth";
import { t } from "~/core/i18n";
import { requirements } from "~/core/registry/requirements";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { ProfileAnswersView } from "~theme/routes/profile/ProfileAnswersView";
// Re-export core's single step action via a RELATIVE path (qwikRouter's production transform
// does not resolve the "~" alias for re-exported actions).
import { useSubmitRequirement } from "../../../core/requirements/useSubmitRequirement";

export { useSubmitRequirement };

/**
 * The person changes the answers their profile shows (#147): the onboarding questions, the same
 * step as at `/profile/setup`, prefilled with their own answers. Without an onboarding form
 * there is nothing to change.
 */
export const useProfileAnswers = routeLoader$(
	async (event): Promise<ProfileAnswersViewData> => {
		const user = await requireAuth(event);
		const [step] = await requirements.settings(user, ["core.onboarding"]);
		if (!step) throw event.redirect(302, "/profile/settings");
		// The viewer's OWN answers: nothing of another person.
		return assertNoPrivateFields({ step, backPath: "/profile/settings" });
	},
);

export default component$(() => {
	const data = useProfileAnswers();
	const submit = useSubmitRequirement();
	return <ProfileAnswersView data={data.value} submit={submit} />;
});

export const head: DocumentHead = { title: t("core.profile.answersTitle") };
