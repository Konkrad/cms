import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { AdminTable } from "~/components/ui/AdminTable/AdminTable";
import { Alert } from "~/components/ui/Alert/Alert";
import { Badge } from "~/components/ui/Badge/Badge";
import { Input } from "~/components/ui/Input/Input";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import { FormDialog } from "~/core/admin/FormDialog/FormDialog";
import {
	FilterRow,
	PageHeader,
	ROW_MENU_DANGER,
	RowMenu,
	ViewSelect,
} from "~/core/admin/Frame/Frame";
import { PAGE_SIZE, Pagination } from "~/core/admin/Pagination/Pagination";
import { formatDate, formatMoney, t } from "~/core/i18n";
import {
	cancelSubscription,
	PaymentActionError,
	refundPayment,
} from "~/core/payments/payments";
import { paymentsService } from "~/core/payments/payments.service";
import { PAYMENT_STATUSES, type PaymentStatus } from "~/core/payments/schema";
import { resolveRefs } from "~/core/registry/refs";
import { requireSystemAdmin } from "~/core/scopes/access";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";

/** Every payment of every module (spec 4.7), newest first, filtered by module and status. */
export const usePayments = routeLoader$(async (event) => {
	await requireSystemAdmin(event);
	const moduleId = event.url.searchParams.get("module") || undefined;
	const statusParam = event.url.searchParams.get("status") ?? "";
	const status = (PAYMENT_STATUSES as readonly string[]).includes(statusParam)
		? (statusParam as PaymentStatus)
		: undefined;
	const page = Math.max(
		1,
		parseInt(event.url.searchParams.get("page") ?? "1", 10) || 1,
	);
	const { rows, total } = await paymentsService.listForAdmin(
		{ moduleId, status },
		{ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
	);
	/** The address with one filter changed, the other kept, back on page 1. */
	const filterHref = (key: "module" | "status", value: string) => {
		const params = new URLSearchParams(event.url.searchParams);
		params.delete("page");
		if (value) params.set(key, value);
		else params.delete(key);
		const qs = params.toString();
		return qs ? `${event.url.pathname}?${qs}` : event.url.pathname;
	};
	const modules = await paymentsService.moduleIds();
	const urls = await resolveRefs(
		rows.flatMap((r) => (r.subjectRef ? [r.subjectRef] : [])),
	);
	return assertNoPrivateFields({
		page,
		total,
		pageSize: PAGE_SIZE,
		moduleOptions: ["", ...modules].map((m) => ({
			value: m,
			label: m || t("admin.payments.allModules"),
			href: filterHref("module", m),
		})),
		moduleHref: filterHref("module", moduleId ?? ""),
		statusOptions: ["", ...PAYMENT_STATUSES].map((st) => ({
			value: st,
			label: st
				? statusLabel(st as PaymentStatus)
				: t("admin.payments.allStatuses"),
			href: filterHref("status", st),
		})),
		statusHref: filterHref("status", status ?? ""),
		payments: rows.map((r) => ({
			id: r.id,
			moduleId: r.moduleId,
			kind: r.kind,
			refId: r.refId,
			status: r.status,
			mode: r.mode,
			provider: r.provider,
			providerRef: r.providerRef,
			amount: formatMoney(r.amount, r.currency),
			refunded:
				r.refundedAmount > 0 ? formatMoney(r.refundedAmount, r.currency) : null,
			left: formatMoney(r.amount - r.refundedAmount, r.currency),
			currency: r.currency.toUpperCase(),
			cancelAt: r.cancelAt,
			payer: [r.user.name, r.user.familyName].filter(Boolean).join(" "),
			subjectRef: r.subjectRef,
			subjectUrl: r.subjectRef ? (urls.get(r.subjectRef) ?? null) : null,
			createdAt: r.createdAt,
			paidAt: r.paidAt,
		})),
	});
});

/** "12,50" / "12.5" (major units, as typed) → minor units; NaN when it is no amount. */
function toMinorUnits(input: string): number {
	const normalized = input.trim().replace(",", ".");
	if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return Number.NaN;
	return Math.round(Number.parseFloat(normalized) * 100);
}

/**
 * Refunds a paid payment through the provider: what is left in full, or the `amount` typed in
 * (a partial refund, #124). The module's `onRefunded` follows with the refund.
 */
export const useRefundPayment = routeAction$(
	async (data, event) => {
		const { user } = await requireSystemAdmin(event);
		// A partial refund names its amount; never fall back to refunding everything.
		if (data.part && !data.amount?.trim())
			return event.fail(400, {
				message: t("core.payments.refundAmountMissing"),
			});
		const keepFee = data.keepFee === "1";
		const amount =
			data.amount && !keepFee ? toMinorUnits(data.amount) : undefined;
		try {
			await refundPayment(data.id, { amount, keepFee, requestedBy: user.id });
		} catch (error) {
			if (error instanceof PaymentActionError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({
		id: z.string().uuid(),
		amount: z.string().max(20).optional(),
		part: z.string().optional(),
		/** "1": everything left minus the provider's processing fee. */
		keepFee: z.string().optional(),
	}),
);

/** Cancels a running subscription through the provider; the module's `onCanceled` follows. */
export const useCancelSubscription = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		try {
			await cancelSubscription(data.id);
		} catch (error) {
			if (error instanceof PaymentActionError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({ id: z.string().uuid() }),
);

const formatDateTime = (iso: string | null) =>
	iso ? formatDate(iso, "dateTime") : "—";

type BadgeVariant = "default" | "success" | "warning" | "error" | "info";

const STATUS_VARIANT: Partial<Record<PaymentStatus, BadgeVariant>> = {
	paid: "success",
	active: "success",
	partially_refunded: "info",
	pending: "warning",
	past_due: "warning",
	failed: "error",
};

const STATUS_LABEL: Record<PaymentStatus, () => string> = {
	pending: () => t("admin.payments.statusLabel.pending"),
	paid: () => t("admin.payments.statusLabel.paid"),
	failed: () => t("admin.payments.statusLabel.failed"),
	expired: () => t("admin.payments.statusLabel.expired"),
	partially_refunded: () => t("admin.payments.statusLabel.partially_refunded"),
	refunded: () => t("admin.payments.statusLabel.refunded"),
	active: () => t("admin.payments.statusLabel.active"),
	past_due: () => t("admin.payments.statusLabel.past_due"),
	canceled: () => t("admin.payments.statusLabel.canceled"),
};

function statusLabel(status: PaymentStatus): string {
	return STATUS_LABEL[status]();
}

export default component$(() => {
	const data = usePayments();
	const refund = useRefundPayment();
	const cancel = useCancelSubscription();
	const { payments } = data.value;
	const error = refund.value?.message ?? cancel.value?.message;

	return (
		<div>
			<PageHeader
				title={t("admin.payments.payments")}
				intro={t("admin.payments.paymentsCreatedByModulesTheir")}
			/>

			<FilterRow>
				<ViewSelect
					label={t("admin.payments.module")}
					options={data.value.moduleOptions.map((o) => ({
						href: o.href,
						label: o.label,
					}))}
					current={data.value.moduleHref}
					testId="payments-module"
				/>
				<ViewSelect
					label={t("admin.payments.status")}
					options={data.value.statusOptions.map((o) => ({
						href: o.href,
						label: o.label,
					}))}
					current={data.value.statusHref}
					testId="payments-status"
				/>
			</FilterRow>

			{error && (
				<Alert variant="error" class="mb-4">
					{error}
				</Alert>
			)}

			<AdminTable
				testId="payments-list"
				columns={[
					{ label: t("admin.payments.col.status") },
					{ label: t("admin.payments.col.module") },
					{ label: t("admin.payments.col.item") },
					{ label: t("admin.payments.col.payer") },
					{ label: t("admin.payments.col.amount") },
					{ label: t("admin.payments.col.created") },
					{ label: t("admin.payments.col.paid") },
					{ label: t("admin.payments.col.providerRef") },
					{ label: t("admin.frame.actions"), srOnly: true },
				]}
				empty={payments.length === 0 ? t("admin.payments.noPayments") : null}
			>
				<tbody>
					{payments.map((p) => (
						<tr key={p.id} data-payment-id={p.id}>
							<td>
								<Badge variant={STATUS_VARIANT[p.status] ?? "default"}>
									{statusLabel(p.status)}
								</Badge>
							</td>
							<td class="font-mono text-xs">
								{p.moduleId}.{p.kind}
							</td>
							<td>
								{p.subjectUrl ? (
									<a
										href={p.subjectUrl}
										class="text-blue-600 hover:text-blue-800"
									>
										{p.subjectRef}
									</a>
								) : (
									<span class="text-gray-500">{p.subjectRef ?? "—"}</span>
								)}
							</td>
							<td>{p.payer}</td>
							<td class="whitespace-nowrap">
								{p.amount}
								{p.refunded && (
									<span class="block text-xs text-text-muted">
										{t("admin.payments.refunded", { amount: p.refunded })}
									</span>
								)}
								{p.cancelAt && (
									<span class="block text-xs text-text-muted">
										{t("admin.payments.endsOn", {
											date: formatDate(p.cancelAt),
										})}
									</span>
								)}
							</td>
							<td class="whitespace-nowrap">{formatDateTime(p.createdAt)}</td>
							<td class="whitespace-nowrap">{formatDateTime(p.paidAt)}</td>
							<td class="font-mono text-xs">
								{p.provider}: {p.providerRef ?? "—"}
							</td>
							<td>
								{((p.mode === "payment" &&
									(p.status === "paid" || p.status === "partially_refunded")) ||
									(p.mode === "subscription" &&
										(p.status === "active" || p.status === "past_due"))) && (
									<RowMenu name={p.payer} testId="payment-menu">
										{p.mode === "payment" ? (
											<>
												<Form action={refund}>
													<input type="hidden" name="id" value={p.id} />
													<ConfirmButton
														question={t("admin.payments.confirmRefund", {
															amount: p.left,
															payer: p.payer,
														})}
														details={t("admin.payments.refundDetails", {
															left: p.left,
														})}
														label={t("admin.payments.refund")}
														class={ROW_MENU_DANGER}
													>
														{t("admin.payments.refund")}
													</ConfirmButton>
												</Form>
												<Form action={refund}>
													<input type="hidden" name="id" value={p.id} />
													<input type="hidden" name="keepFee" value="1" />
													<ConfirmButton
														question={t(
															"admin.payments.confirmRefundMinusFee",
															{
																amount: p.left,
																payer: p.payer,
															},
														)}
														details={t("admin.payments.refundMinusFeeDetails")}
														label={t("admin.payments.refundMinusFee")}
														class={ROW_MENU_DANGER}
														data-testid="payment-refund-minus-fee"
													>
														{t("admin.payments.refundMinusFee")}
													</ConfirmButton>
												</Form>
												<FormDialog
													label={t("admin.payments.refundPart")}
													title={t("admin.payments.confirmRefundPart", {
														amount: p.amount,
														payer: p.payer,
													})}
													submitLabel={t("admin.payments.refund")}
													action={refund}
													variant="secondary"
													testId="payment-refund-part"
												>
													<input type="hidden" name="id" value={p.id} />
													<input type="hidden" name="part" value="1" />
													<p class="text-sm text-text-muted">
														{t("admin.payments.refundPartDetails", {
															currency: p.currency,
															left: p.left,
														})}
													</p>
													<Input
														label={t("admin.payments.refundAmount")}
														name="amount"
														inputMode="decimal"
														required
														data-testid="payment-refund-amount"
													/>
												</FormDialog>
											</>
										) : (
											<Form action={cancel}>
												<input type="hidden" name="id" value={p.id} />
												<ConfirmButton
													question={t("admin.payments.confirmCancel", {
														payer: p.payer,
													})}
													details={t("admin.payments.cancelDetails")}
													label={t("admin.payments.cancel")}
													class={ROW_MENU_DANGER}
												>
													{t("admin.payments.cancel")}
												</ConfirmButton>
											</Form>
										)}
									</RowMenu>
								)}
							</td>
						</tr>
					))}
				</tbody>
				<div q:slot="footer">
					<Pagination
						page={data.value.page}
						totalPages={Math.ceil(data.value.total / data.value.pageSize)}
						total={data.value.total}
						pageSize={data.value.pageSize}
					/>
				</div>
			</AdminTable>
		</div>
	);
});
