import { $, component$, useSignal } from "@qwik.dev/core";
import { Button } from "~/components/ui/Button";
import { t } from "~/contracts/i18n";
import type {
	CancelMembershipAction,
	JoinMembershipAction,
	MembershipFeePageData,
	ResumeMembershipAction,
} from "~/contracts/membership-fees";

/** The membership fee page (`/membership`): join, see and cancel the subscription. */
export const MembershipView = component$<{
	data: MembershipFeePageData;
	joinAction: JoinMembershipAction;
	cancelAction: CancelMembershipAction;
	resumeAction: ResumeMembershipAction;
}>(({ data, joinAction, cancelAction, resumeAction }) => {
	const busy = useSignal(false);
	const confirmCancel = useSignal(false);
	const error = useSignal("");

	const join = $(async () => {
		busy.value = true;
		error.value = "";
		const result = await joinAction.submit();
		if (result.value?.checkoutUrl) {
			window.location.assign(result.value.checkoutUrl);
			return;
		}
		error.value = result.value?.message ?? t("theme.membership.failed");
		busy.value = false;
	});

	const price =
		data.interval === "month"
			? t("theme.membership.perMonth", { fee: data.fee })
			: t("theme.membership.perYear", { fee: data.fee });

	return (
		<div class="max-w-2xl mx-auto px-4 py-8" data-testid="membership-page">
			<h1 class="text-2xl font-bold text-text-heading mb-2">
				{t("theme.membership.title", { tier: data.tierLabel })}
			</h1>
			<p class="text-text-secondary mb-6">{price}</p>

			{data.returned === "waiting" && (
				<p class="mb-4 rounded-md bg-bg px-4 py-3 text-sm text-text">
					{t("theme.membership.waiting")}
				</p>
			)}
			{data.returned === "failed" && (
				<p class="mb-4 rounded-md bg-bg px-4 py-3 text-sm text-error">
					{t("theme.membership.paymentFailed")}
				</p>
			)}

			<div
				class="bg-white border border-border rounded-lg p-6 space-y-4"
				data-testid={`membership-state-${data.state}`}
			>
				{data.state === "join" && (
					<>
						<p class="text-text">{t("theme.membership.joinIntro")}</p>
						<Button
							type="button"
							disabled={busy.value}
							onClick$={join}
							data-testid="membership-join"
						>
							{busy.value
								? t("theme.membership.redirecting")
								: t("theme.membership.join", { price })}
						</Button>
					</>
				)}

				{data.state === "member" && (
					<p class="text-text">{t("theme.membership.alreadyMember")}</p>
				)}

				{(data.state === "active" || data.state === "past_due") && (
					<>
						<p class="text-text">
							{data.since
								? t("theme.membership.activeSince", { date: data.since })
								: t("theme.membership.active")}
						</p>
						{data.state === "past_due" && (
							<p class="text-sm text-error">{t("theme.membership.pastDue")}</p>
						)}
						{confirmCancel.value ? (
							<div class="space-y-3">
								<p class="text-sm text-text">
									{t("theme.membership.cancelQuestion")}
								</p>
								<div class="flex gap-2">
									<Button
										type="button"
										variant="secondary"
										onClick$={() => {
											confirmCancel.value = false;
										}}
									>
										{t("theme.membership.keep")}
									</Button>
									<Button
										type="button"
										variant="danger"
										disabled={busy.value}
										data-testid="membership-cancel-confirm"
										onClick$={async () => {
											busy.value = true;
											error.value = "";
											const result = await cancelAction.submit();
											busy.value = false;
											confirmCancel.value = false;
											if (result.value?.failed)
												error.value =
													result.value.message ?? t("theme.membership.failed");
										}}
									>
										{t("theme.membership.cancel")}
									</Button>
								</div>
							</div>
						) : (
							<Button
								type="button"
								variant="secondary"
								data-testid="membership-cancel"
								onClick$={() => {
									confirmCancel.value = true;
								}}
							>
								{t("theme.membership.cancel")}
							</Button>
						)}
					</>
				)}

				{data.state === "canceling" && (
					<>
						<p class="text-text">
							{t("theme.membership.endsOn", { date: data.endsOn ?? "" })}
						</p>
						<Button
							type="button"
							variant="secondary"
							disabled={busy.value}
							data-testid="membership-resume"
							onClick$={async () => {
								busy.value = true;
								error.value = "";
								const result = await resumeAction.submit();
								busy.value = false;
								if (result.value?.failed)
									error.value =
										result.value.message ?? t("theme.membership.failed");
							}}
						>
							{t("theme.membership.resume")}
						</Button>
					</>
				)}

				{error.value && <p class="text-sm text-error">{error.value}</p>}
			</div>
		</div>
	);
});
