import { component$ } from "@qwik.dev/core";
import { routeAction$, z, zod$ } from "@qwik.dev/router";
import { isPlatformAdmin, PaymentActionError } from "~/core";
import { Alert, formatCurrency, t } from "~/core/ui";
import TransactionsList from "../components/TransactionsList";
import { orderRefundsService } from "../services/order-refunds";
import { transactionsService } from "../services/transactions";
import { requireAdminEvent } from "./event-guards";
import type { AdminTransactionsData } from "./transactions-data";

/**
 * Refunds a paid order of this event (#124): the chosen units of its items, or (`all`) all that
 * is left. Platform admins only: the money goes back through the payment provider.
 */
export const useRefundOrder = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireAdminEvent(event);
		if (!(await isPlatformAdmin(user))) throw event.error(403, "Forbidden");
		const order = await transactionsService.getById(data.transactionId);
		if (!order || order.eventId !== target.id)
			throw event.error(404, "Order not found");
		try {
			await orderRefundsService.refund(
				order,
				data.all ? null : (data.items ?? []),
				user.id,
				{ keepFee: !!data.all && data.keepFee === "1" },
			);
		} catch (error) {
			if (error instanceof PaymentActionError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({
		transactionId: z.string().uuid(),
		all: z.string().optional(),
		/** With `all`: everything left minus the payment provider's processing fee. */
		keepFee: z.string().optional(),
		items: z
			.array(
				z.object({
					itemId: z.string(),
					quantity: z.coerce.number().int().min(0).max(1000),
				}),
			)
			.optional(),
	}),
);

type Props = { data: AdminTransactionsData };

export const AdminEventTransactions = component$<Props>(({ data }) => {
	const transactions = data.transactions;
	const refund = useRefundOrder();

	// Amounts are stored in EUR (floats). Don't divide by 100 here.
	const formatEuro = (amount: number) => formatCurrency(amount, "EUR");

	// Only completed orders count; pending, canceled and refunded ones are listed below.
	const paid = transactions.filter((item) => item.status === "paid");
	// Partly refunded orders count with what stayed paid.
	const totalRevenue = paid.reduce(
		(sum, item) => sum + item.totalAmount - item.refundedAmount,
		0,
	);
	const totalFees = paid.reduce((sum, item) => sum + item.transactionFee, 0);
	const netRevenue = totalRevenue - totalFees;

	return (
		<div class="space-y-6">
			<div>
				<h2 class="text-lg font-semibold text-gray-900">
					{t("events.admin.transactions.transactions")}
				</h2>
				<p class="text-gray-600">
					{t("events.admin.transactions.reviewAllPurchasesAndFinancial")}
				</p>
			</div>

			<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
				<div class="bg-white rounded-lg shadow-md p-6">
					<p class="text-sm text-gray-600 mb-1">
						{t("events.admin.transactions.totalRevenue")}
					</p>
					<p class="text-3xl font-bold text-gray-900">
						{formatEuro(totalRevenue)}
					</p>
					<p class="text-sm text-gray-500 mt-1">
						{t("events.admin.transactions.paidTransactions", {
							count: paid.length,
						})}
					</p>
				</div>

				<div class="bg-white rounded-lg shadow-md p-6">
					<p class="text-sm text-gray-600 mb-1">
						{t("events.admin.transactions.fees")}
					</p>
					<p class="text-3xl font-bold text-red-600">{formatEuro(totalFees)}</p>
					<p class="text-sm text-gray-500 mt-1">
						{t("events.admin.transactions.processingCosts")}
					</p>
				</div>

				<div class="bg-white rounded-lg shadow-md p-6">
					<p class="text-sm text-gray-600 mb-1">
						{t("events.admin.transactions.netRevenue")}
					</p>
					<p class="text-3xl font-bold text-green-600">
						{formatEuro(netRevenue)}
					</p>
					<p class="text-sm text-gray-500 mt-1">
						{t("events.admin.transactions.afterFees")}
					</p>
				</div>
			</div>

			<div>
				<h3 class="text-xl font-semibold mb-4">
					{t("events.admin.transactions.transactionHistory")}
				</h3>
				{refund.value?.failed && (
					<Alert variant="error" class="mb-4">
						{refund.value.message}
					</Alert>
				)}
				<TransactionsList
					transactions={transactions}
					refundAction={data.canRefund ? refund : undefined}
				/>
			</div>
		</div>
	);
});
