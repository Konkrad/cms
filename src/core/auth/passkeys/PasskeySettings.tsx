import { $, component$, useSignal } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import { Alert } from "~/components/ui/Alert/Alert";
import { Button } from "~/components/ui/Button/Button";
import { Input } from "~/components/ui/Input/Input";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import { formatDate, t } from "~/core/i18n";
import type {
	useAddPasskey,
	useAddPasskeyOptions,
	useRemovePasskey,
} from "./usePasskeyActions";

export interface PasskeyRow {
	id: string;
	name: string;
	createdAt: string;
	lastUsedAt: string | null;
}

/**
 * The person's passkeys in their settings (#55): add one on this device, see when each was
 * last used, remove one. Core (not themed), like the login itself.
 */
export const PasskeySettings = component$<{
	passkeys: PasskeyRow[];
	optionsAction: ReturnType<typeof useAddPasskeyOptions>;
	addAction: ReturnType<typeof useAddPasskey>;
	removeAction: ReturnType<typeof useRemovePasskey>;
}>(({ passkeys, optionsAction, addAction, removeAction }) => {
	const name = useSignal("");
	const error = useSignal("");
	const busy = useSignal(false);

	const add = $(async () => {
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
			const { startRegistration } = await import("@simplewebauthn/browser");
			const response = await startRegistration({
				optionsJSON: value.options,
			}).catch(() => null);
			if (!response) {
				error.value = t("core.passkeys.canceled");
				return;
			}
			const result = await addAction.submit({
				challengeId: value.challengeId,
				response: JSON.stringify(response),
				name: name.value,
			});
			if (result.value?.failed) {
				error.value =
					(result.value as { message?: string }).message ??
					t("core.passkeys.notAccepted");
				return;
			}
			name.value = "";
		} finally {
			busy.value = false;
		}
	});

	return (
		<section id="passkeys" class="space-y-3" data-testid="passkey-settings">
			<h2 class="text-xl font-semibold text-text">
				{t("core.passkeys.title")}
			</h2>
			<p class="text-sm text-text-secondary">{t("core.passkeys.intro")}</p>
			{error.value && <Alert variant="error">{error.value}</Alert>}
			{passkeys.length > 0 && (
				<ul class="divide-y divide-border rounded-lg border border-border">
					{passkeys.map((p) => (
						<li
							key={p.id}
							class="flex items-center justify-between gap-3 px-4 py-3"
						>
							<div>
								<p class="font-medium text-text">{p.name}</p>
								<p class="text-sm text-text-secondary">
									{p.lastUsedAt
										? t("core.passkeys.lastUsed", {
												date: formatDate(p.lastUsedAt, "dateTime"),
											})
										: t("core.passkeys.added", {
												date: formatDate(p.createdAt, "dateTime"),
											})}
								</p>
							</div>
							<Form action={removeAction}>
								<input type="hidden" name="id" value={p.id} />
								<ConfirmButton
									question={t("core.passkeys.confirmRemove", { name: p.name })}
									label={t("core.passkeys.remove")}
								>
									{t("core.passkeys.remove")}
								</ConfirmButton>
							</Form>
						</li>
					))}
				</ul>
			)}
			<div class="flex flex-wrap items-end gap-3">
				<Input
					label={t("core.passkeys.nameLabel")}
					placeholder={t("core.passkeys.namePlaceholder")}
					value={name.value}
					maxLength={60}
					onInput$={(e) => {
						name.value = (e.target as HTMLInputElement).value;
					}}
				/>
				<Button type="button" disabled={busy.value} onClick$={add}>
					{t("core.passkeys.add")}
				</Button>
			</div>
		</section>
	);
});
