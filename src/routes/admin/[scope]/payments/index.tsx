import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { AdminTable } from "~/components/ui/AdminTable/AdminTable";
import { Alert } from "~/components/ui/Alert/Alert";
import { Badge } from "~/components/ui/Badge/Badge";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import {
	FilterRow,
	PageHeader,
	ROW_MENU_DANGER,
	RowMenu,
	ViewSelect,
} from "~/core/admin/Frame/Frame";
import { PAGE_SIZE, Pagination } from "~/core/admin/Pagination/Pagination";
import { formatDate, formatMoney, t } from "~/core/i18n";
import { donations } from "~/core/payments/donations";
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
	const donationsOnly = event.url.searchParams.get("kind") === "donations";
	const statusParam = event.url.searchParams.get("status") ?? "";
	const status = (PAYMENT_STATUSES as readonly string[]).includes(statusParam)
		? (statusParam as PaymentStatus)
		: undefined;
	const page = Math.max(
		1,
		parseInt(event.url.searchParams.get("page") ?? "1", 10) || 1,
	);
	const { rows, total } = await paymentsService.listForAdmin(
		{ moduleId, status, donations: donationsOnly },
		{ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
	);
	/** The address with one filter changed, the other kept, back on page 1. */
	const filterHref = (key: "module" | "status" | "kind", value: string) => {
		const params = new URLSearchParams(event.url.searchParams);
		params.delete("page");
		if (value) params.set(key, value);
		else params.delete(key);
		const qs = params.toString();
		return qs ? `${event.url.pathname}?${qs}` : event.url.pathname;
	};
	const modules = await paymentsService.moduleIds();
	const paidDonations = donationsOnly
		? [...(await paymentsService.paidDonations(moduleId))].map(
				([currency, amount]) => formatMoney(amount, currency),
			)
		: [];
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
		kindOptions: [
			{ label: t("admin.payments.allKinds"), href: filterHref("kind", "") },
			{
				label: t("admin.payments.withDonation"),
				href: filterHref("kind", "donations"),
			},
		],
		kindHref: filterHref("kind", donationsOnly ? "donations" : ""),
		paidDonations,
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
			donation: donations.amountOf(r.lines)
				? formatMoney(donations.amountOf(r.lines), r.currency)
				: null,
			payer: [r.user.name, r.user.familyName].filter(Boolean).join(" "),
			subjectRef: r.subjectRef,
			subjectUrl: r.subjectRef ? (urls.get(r.subjectRef) ?? null) : null,
			createdAt: r.createdAt,
			paidAt: r.paidAt,
		})),
	});
});

/** Refunds a paid payment in full through the provider; the module's `onRefunded` follows. */
export const useRefundPayment = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		try {
			await refundPayment(data.id);
		} catch (error) {
			if (error instanceof PaymentActionError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({ id: z.string().uuid() }),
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
	pending: "warning",
	past_due: "warning",
	failed: "error",
};

const STATUS_LABEL: Record<PaymentStatus, () => string> = {
	pending: () => t("admin.payments.statusLabel.pending"),
	paid: () => t("admin.payments.statusLabel.paid"),
	failed: () => t("admin.payments.statusLabel.failed"),
	expired: () => t("admin.payments.statusLabel.expired"),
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
				<ViewSelect
					label={t("admin.payments.kind")}
					options={data.value.kindOptions}
					current={data.value.kindHref}
					testId="payments-kind"
				/>
			</FilterRow>

			{data.value.paidDonations.length > 0 && (
				<p class="mb-4 text-sm text-gray-700" data-testid="paid-donations">
					{t("admin.payments.paidDonations", {
						amount: data.value.paidDonations.join(", "),
					})}
				</p>
			)}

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
								{p.donation && (
									<div class="text-xs text-gray-500">
										{t("admin.payments.ofWhichDonation", {
											amount: p.donation,
										})}
									</div>
								)}
							</td>
							<td class="whitespace-nowrap">{formatDateTime(p.createdAt)}</td>
							<td class="whitespace-nowrap">{formatDateTime(p.paidAt)}</td>
							<td class="font-mono text-xs">
								{p.provider}: {p.providerRef ?? "—"}
							</td>
							<td>
								{((p.mode === "payment" && p.status === "paid") ||
									(p.mode === "subscription" &&
										(p.status === "active" || p.status === "past_due"))) && (
									<RowMenu name={p.payer} testId="payment-menu">
										{p.mode === "payment" ? (
											<Form action={refund}>
												<input type="hidden" name="id" value={p.id} />
												<ConfirmButton
													question={t("admin.payments.confirmRefund", {
														amount: p.amount,
														payer: p.payer,
													})}
													details={t("admin.payments.refundDetails")}
													label={t("admin.payments.refund")}
													class={ROW_MENU_DANGER}
												>
													{t("admin.payments.refund")}
												</ConfirmButton>
											</Form>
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
