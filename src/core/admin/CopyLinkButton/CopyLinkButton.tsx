import { component$, useSignal } from "@qwik.dev/core";
import { Button } from "~/components/ui/Button/Button";
import { t } from "~/core/i18n";

/**
 * Copies an item's full public address (the site's origin + `path`), so organisers can paste
 * it into a note, an email or a chat. Says "Copied" for a moment afterwards.
 */
export const CopyLinkButton = component$<{ path: string; testId?: string }>(
	({ path, testId }) => {
		const copied = useSignal(false);
		return (
			<Button
				type="button"
				variant="secondary"
				data-testid={testId ?? "copy-link"}
				onClick$={async () => {
					await navigator.clipboard.writeText(
						new URL(path, window.location.origin).toString(),
					);
					copied.value = true;
					setTimeout(() => {
						copied.value = false;
					}, 2000);
				}}
			>
				{copied.value ? t("admin.copyLink.copied") : t("admin.copyLink.copy")}
			</Button>
		);
	},
);
