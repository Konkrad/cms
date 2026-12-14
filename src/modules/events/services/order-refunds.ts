import { and, eq, isNotNull } from "drizzle-orm";
import { db, moduleSettings, PaymentActionError, payments, t } from "~/core";
import { events } from "../schema/events";
import { tickets } from "../schema/tickets";
import {
	type RefundItems,
	type TransactionSummary,
	transactionsService,
} from "./transactions";

/** One line of a paid order and how much of it can still be refunded. */
export interface RefundableItem {
	itemId: string;
	productId: string;
	/** Units that can still be refunded: not refunded yet, and for tickets not scanned. */
	quantity: number;
	/** EUR per unit. */
	unitPrice: number;
}

/** Minor units the checkout charged for one unit (the line amount `payments.create` got). */
const unitMinor = (unitPrice: number) => Math.round(unitPrice * 100);

/**
 * Refunds of paid ticket orders (#74, #124): admins refund single items or the whole order,
 * buyers their own order within the self-refund window. The money goes back through core's
 * payments; the order changes when its `onRefunded` handler runs. Server-only.
 */
export const orderRefundsService = {
	/** What can still be refunded of each item of a paid order with a payment. */
	async refundableItems(order: TransactionSummary): Promise<RefundableItem[]> {
		if (order.status !== "paid" || !order.paymentId) return [];
		const items = await transactionsService.itemsOf(order.id);
		const issued = await db
			.select({ productId: tickets.productId, scannedAt: tickets.scannedAt })
			.from(tickets)
			.where(eq(tickets.transactionId, order.id));
		return items.map((item) => {
			const own = issued.filter((t) => t.productId === item.productId);
			const open = item.quantity - item.refundedQuantity;
			return {
				itemId: item.id,
				productId: item.productId,
				// Tickets: only unused ones can be refunded through the order.
				quantity:
					own.length > 0
						? Math.min(open, own.filter((t) => !t.scannedAt).length)
						: open,
				unitPrice: item.unitPrice,
			};
		});
	},

	/**
	 * Refunds a paid order through its payment: these `items`, or (null) everything left, in
	 * full or (`keepFee`) minus the payment provider's processing fee. Throws
	 * `PaymentActionError` (show its message) when nothing of that can be refunded.
	 */
	async refund(
		order: TransactionSummary,
		items: RefundItems | null,
		requestedBy: string,
		options: { keepFee?: boolean } = {},
	): Promise<void> {
		if (order.status !== "paid" || !order.paymentId)
			throw new PaymentActionError(t("events.refunds.notRefundable"));
		if (items === null) {
			await payments.refund({ module: "events" }, order.paymentId, {
				requestedBy,
				keepFee: options.keepFee,
			});
			return;
		}
		const refundable = new Map(
			(await this.refundableItems(order)).map((r) => [r.itemId, r]),
		);
		let amount = 0;
		const chosen = items.filter((i) => i.quantity > 0);
		for (const { itemId, quantity } of chosen) {
			const item = refundable.get(itemId);
			if (!item || !Number.isInteger(quantity) || quantity > item.quantity)
				throw new PaymentActionError(t("events.refunds.tooMany"));
			amount += unitMinor(item.unitPrice) * quantity;
		}
		if (chosen.length === 0 || amount <= 0)
			throw new PaymentActionError(t("events.refunds.nothingChosen"));
		await payments.refund({ module: "events" }, order.paymentId, {
			amount,
			data: { items: chosen },
			requestedBy,
		});
	},

	/**
	 * Until when the buyer may cancel and refund this order themselves (#74): `selfRefundHours`
	 * after buying and before the event starts, while no ticket of it was scanned and something
	 * is left to refund. Null when they may not (or the setting is 0).
	 */
	async selfRefundUntil(
		order: TransactionSummary,
		now: Date = new Date(),
	): Promise<string | null> {
		const hours = moduleSettings("events").selfRefundHours;
		if (hours <= 0 || order.status !== "paid" || !order.paymentId) return null;
		const [event] = await db
			.select({ startDate: events.startDate })
			.from(events)
			.where(eq(events.id, order.eventId));
		if (!event) return null;
		const until = Math.min(
			new Date(order.paymentDate).getTime() + hours * 3600_000,
			new Date(event.startDate).getTime(),
		);
		if (until <= now.getTime()) return null;
		if (await this.hasScannedTicket(order.id)) return null;
		if (
			(await payments.refundableAmount(
				{ module: "events" },
				order.paymentId,
			)) <= 0
		)
			return null;
		return new Date(until).toISOString();
	},

	async hasScannedTicket(orderId: string): Promise<boolean> {
		const [row] = await db
			.select({ id: tickets.id })
			.from(tickets)
			.where(
				and(eq(tickets.transactionId, orderId), isNotNull(tickets.scannedAt)),
			)
			.limit(1);
		return row !== undefined;
	},
};
