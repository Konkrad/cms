import { component$ } from "@qwik.dev/core";
import { t } from "~/core/ui";
import type { useRefundOrder } from "../../admin/transactions";
import type { products, transactionItems } from "../../schema";
import type { Transaction } from "../../schema/transactions";
import TransactionCard from "../TransactionCard/TransactionCard";

interface TransactionWithDetails extends Omit<Transaction, "participants"> {
	user: { id: string; name: string; familyName: string; email: string | null };
	items: Array<
		typeof transactionItems.$inferSelect & {
			product: typeof products.$inferSelect;
		}
	>;
	/** Units of each item (by item id) that can still be refunded. */
	refundable: Record<string, number>;
}

interface TransactionsListProps {
	transactions: TransactionWithDetails[];
	/** Set for platform admins: refunds of paid orders. */
	refundAction?: ReturnType<typeof useRefundOrder>;
}

export default component$<TransactionsListProps>(
	({ transactions, refundAction }) => {
		if (transactions.length === 0) {
			return (
				<div class="bg-white rounded-lg shadow-md p-8 text-center">
					<p class="text-gray-500">
						{t("events.transactionsList.noTransactionsYet")}
					</p>
				</div>
			);
		}

		return (
			<div class="space-y-3">
				{transactions.map((transaction) => (
					<TransactionCard
						key={transaction.id}
						transaction={transaction}
						refundAction={refundAction}
					/>
				))}
			</div>
		);
	},
);
