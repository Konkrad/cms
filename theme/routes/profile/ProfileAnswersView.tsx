import { component$ } from "@qwik.dev/core";
import { Alert } from "~/components/ui/Alert";
import { t } from "~/contracts/i18n";
import type {
	ProfileAnswersViewData,
	SubmitRequirementAction,
} from "~/contracts/onboarding";
import { RequirementStep } from "~theme/shared/RequirementStep/RequirementStep";
import { SetupLayout } from "~theme/shared/SetupLayout/SetupLayout";

/** Themed view of `/profile/answers`: the person changes their onboarding answers (#147). */
export const ProfileAnswersView = component$<{
	data: ProfileAnswersViewData;
	submit: SubmitRequirementAction;
}>(({ data, submit }) => {
	const saved = (submit.value as { success?: boolean } | undefined)?.success;
	return (
		<SetupLayout
			title={t("theme.profileAnswers.title")}
			description={t("theme.profileAnswers.intro")}
			backHref={data.backPath}
		>
			{saved && (
				<div data-testid="profile-answers-saved">
					<Alert variant="success">{t("theme.profileAnswers.saved")}</Alert>
				</div>
			)}
			<RequirementStep
				key={data.step.id}
				step={data.step}
				action={submit}
				submitLabel={t("theme.profileAnswers.save")}
			/>
		</SetupLayout>
	);
});
