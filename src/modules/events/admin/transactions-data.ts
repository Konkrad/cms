import type { RequestEventLoader } from "@qwik.dev/router";
import { isPlatformAdmin } from "~/core";
import { orderRefundsService } from "../services/order-refunds";
import { transactionsService } from "../services/transactions";
import { requireAdminEvent } from "./event-guards";

/** Server-only: import from route loaders only, never from components. */
export async function loadAdminTransactions(event: RequestEventLoader) {
	const { event: target, user } = await requireAdminEvent(event);
	const transactions = await transactionsService.getByEventIdWithBuyerEmail(
		target.id,
	);
	// Refunds send money back: platform admins only (like the payments list).
	const canRefund = await isPlatformAdmin(user);
	return {
		eventId: target.id,
		canRefund,
		transactions: await Promise.all(
			transactions.map(async (tx) => ({
				...tx,
				/** Units of each item (by item id) that can still be refunded. */
				refundable: canRefund
					? Object.fromEntries(
							(await orderRefundsService.refundableItems(tx)).map((r) => [
								r.itemId,
								r.quantity,
							]),
						)
					: {},
			})),
		),
	};
}

export type AdminTransactionsData = Awaited<
	ReturnType<typeof loadAdminTransactions>
>;
