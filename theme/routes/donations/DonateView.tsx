import { component$, useSignal } from "@qwik.dev/core";
import { Form } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import type { DonateAction, DonateData } from "~/contracts/donations";
import { formatCurrency, t } from "~/contracts/i18n";

/** Themed view for the donation page (`/donate`). Paying continues on the provider's page. */
export const DonateView = component$<{
	data: DonateData;
	donate: DonateAction;
}>(({ data, donate }) => {
	// In the main unit (euros), as typed.
	const amount = useSignal(String(data.suggested / 100));
	const failed = donate.value?.failed
		? ((donate.value as { message?: string }).message ??
			t("theme.donate.invalidAmount"))
		: null;

	return (
		<div class="max-w-xl mx-auto px-4 py-12">
			<h1 class="text-3xl font-bold text-text-heading mb-2">
				{t("theme.donate.title")}
			</h1>
			<p class="text-text-secondary mb-8">{t("theme.donate.intro")}</p>

			{data.payment?.status === "paid" && (
				<p
					class="mb-6 p-4 rounded-lg bg-success-bg text-success"
					data-testid="donation-thanks"
				>
					{t("theme.donate.thanks")}
				</p>
			)}
			{data.payment &&
				data.payment.status === "pending" &&
				!data.payment.canceled && (
					<p class="mb-6 p-4 rounded-lg bg-surface-muted text-text-secondary">
						{t("theme.donate.processing")}
					</p>
				)}
			{data.payment?.canceled && data.payment.status !== "paid" && (
				<p class="mb-6 p-4 rounded-lg bg-surface-muted text-text-secondary">
					{t("theme.donate.canceled")}
				</p>
			)}

			{!data.enabled ? (
				<p class="text-text-secondary" data-testid="donations-unavailable">
					{t("theme.donate.unavailable")}
				</p>
			) : !data.isLoggedIn ? (
				<div class="space-y-3">
					<p class="text-text-secondary">{t("theme.donate.loginFirst")}</p>
					<Button href="/login">{t("theme.donate.login")}</Button>
				</div>
			) : (
				<Form action={donate} class="space-y-5" data-testid="donate-form">
					<div class="flex flex-wrap gap-2">
						{data.presets.map((preset) => (
							<Button
								key={preset}
								type="button"
								variant={
									amount.value === String(preset / 100)
										? "primary"
										: "secondary"
								}
								onClick$={() => {
									amount.value = String(preset / 100);
								}}
							>
								{formatCurrency(preset / 100, "EUR")}
							</Button>
						))}
					</div>
					<label class="flex flex-col gap-1">
						<span class="text-sm font-medium text-text">
							{t("theme.donate.amount")}
						</span>
						<input
							type="number"
							name="amount"
							min="1"
							step="0.01"
							required
							bind:value={amount}
							class="w-40 px-3 py-2 border rounded-lg border-border-strong"
						/>
					</label>
					{failed && <p class="text-error text-sm">{failed}</p>}
					<Button type="submit" disabled={donate.isRunning}>
						{t("theme.donate.submit")}
					</Button>
				</Form>
			)}
		</div>
	);
});
