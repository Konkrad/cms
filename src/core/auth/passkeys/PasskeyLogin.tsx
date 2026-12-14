import { $, component$, useSignal } from "@qwik.dev/core";
import { Alert } from "~/components/ui/Alert/Alert";
import { Button } from "~/components/ui/Button/Button";
import { t } from "~/core/i18n";
import type {
	usePasskeyLogin,
	usePasskeyLoginOptions,
} from "~/routes/login/index";

/**
 * "Log in with a passkey" (#55) under the email form: no email needed, the browser offers the
 * passkeys it has for this site. Only shown where the browser supports passkeys.
 */
export const PasskeyLogin = component$<{
	optionsAction: ReturnType<typeof usePasskeyLoginOptions>;
	loginAction: ReturnType<typeof usePasskeyLogin>;
}>(({ optionsAction, loginAction }) => {
	const error = useSignal("");
	const busy = useSignal(false);

	const login = $(async () => {
		busy.value = true;
		error.value = "";
		try {
			const options = await optionsAction.submit();
			const value = options.value;
			if (!value || value.failed || !("options" in value)) {
				error.value =
					(value as { message?: string } | undefined)?.message ??
					t("core.passkeys.notAccepted");
				return;
			}
			const { startAuthentication } = await import("@simplewebauthn/browser");
			const response = await startAuthentication({
				optionsJSON: value.options,
			}).catch(() => null);
			if (!response) {
				error.value = t("core.passkeys.canceled");
				return;
			}
			const result = await loginAction.submit({
				challengeId: value.challengeId,
				response: JSON.stringify(response),
			});
			if (result.value?.failed)
				error.value =
					(result.value as { message?: string }).message ??
					t("core.passkeys.notAccepted");
			// On success the action redirects.
		} finally {
			busy.value = false;
		}
	});

	return (
		<div class="mt-6 space-y-3" data-testid="passkey-login">
			<p class="text-center text-sm text-text-secondary">
				{t("core.passkeys.or")}
			</p>
			{error.value && <Alert variant="error">{error.value}</Alert>}
			<Button
				type="button"
				variant="secondary"
				class="w-full"
				disabled={busy.value}
				onClick$={login}
			>
				{t("core.passkeys.login")}
			</Button>
		</div>
	);
});
