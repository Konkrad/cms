import { useSignal, useTask$ } from "@qwik.dev/core";
import { type RequestEventCommon, server$ } from "@qwik.dev/router";
import type { RequirementStepData } from "~/contracts/requirements";
import { assertNoPrivateFields, requireModuleAuth, requirements } from "~/core";
import { MATRIX_ACCOUNT } from "./requirements";

const fetchMatrixSettings = server$(async function () {
	const user = await requireModuleAuth(this as RequestEventCommon, "matrix");
	// The viewer's OWN Matrix ID, prefilled to change it.
	return assertNoPrivateFields(
		await requirements.settings(user, [MATRIX_ACCOUNT]),
	);
});

/** The Matrix ID as an editable setting (`profile.settings`); empty without a homeserver. */
export function useMatrixSettings() {
	const steps = useSignal<RequirementStepData[]>([]);
	useTask$(async () => {
		steps.value = await fetchMatrixSettings();
	});
	return steps;
}
