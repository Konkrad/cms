import { component$ } from "@qwik.dev/core";
import type { SlotComponents, SlotProps } from "~/contracts/slots";
import { useSubmitRequirement } from "~/core/setup-actions";
import { Alert, t } from "~/core/ui";
import { RequirementStep } from "~theme/shared/RequirementStep/RequirementStep";
import { useMatrixSettings } from "./useMatrixSlots";

/** `profile.settings`: the person's Matrix ID, for the chapter rooms. */
const MatrixSettings = component$<SlotProps["profile.settings"]>(() => {
	const steps = useMatrixSettings();
	const action = useSubmitRequirement();
	if (steps.value.length === 0) return null;
	const saved =
		action.value && "success" in action.value && action.value.success
			? action.value.requirementId
			: null;
	return (
		<section class="space-y-2" data-testid="matrix-settings">
			{steps.value.map((step) => (
				<div key={step.id} class="space-y-2">
					<RequirementStep
						step={step}
						action={action}
						submitLabel={t("matrix.account.save")}
					/>
					{saved === step.id && (
						<Alert variant="success">{t("matrix.account.saved")}</Alert>
					)}
				</div>
			))}
		</section>
	);
});

/** The matrix module's slot components (manifest `slots`; listed in the client-safe registry). */
export const matrixSlots: SlotComponents = {
	"profile.settings": MatrixSettings,
};
