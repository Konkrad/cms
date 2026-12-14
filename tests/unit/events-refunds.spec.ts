/**
 * Refunds of ticket orders (#124, #74): a refund of some items cancels that many unused tickets
 * and frees their places, once per refund; a full refund covers what is left (used tickets keep
 * their place); refund amounts come from the order's prices; buyers may refund their own order
 * within the self-refund window only.
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PaymentInfo } from "~/core";
import { db } from "~/core/db/connection";
import {
	PaymentActionError,
	setPaymentProvider,
} from "~/core/payments/payments";
import { paymentsService } from "~/core/payments/payments.service";
import type { PaymentProvider } from "~/core/payments/provider";
import { payments as paymentsTable } from "~/core/payments/schema";
import { onTicketsPaid, onTicketsRefunded } from "~/modules/events/payments";
import { tickets } from "~/modules/events/schema/tickets";
import { orderRefundsService } from "~/modules/events/services/order-refunds";
import { productsService } from "~/modules/events/services/products";
import { ticketsService } from "~/modules/events/services/tickets";
import { transactionsService } from "~/modules/events/services/transactions";
import { createTestEvent, createTestUser, openDb } from "./helpers";

const cleanups: Array<() => void> = [];
afterAll(async () => {
	setPaymentProvider(undefined);
	for (const fn of cleanups.splice(0).reverse()) fn();
});

function fakeProvider() {
	return {
		id: "stripe",
		createCheckout: vi.fn(async () => ({
			providerRef: "cs_x",
			url: "https://x",
		})),
		verifyWebhook: vi.fn(() => {
			throw new Error("not used");
		}),
		refund: vi.fn(async () => ({ refundId: `re_${crypto.randomUUID()}` })),
		cancelSubscription: vi.fn(async () => ({ endsAt: null })),
		resumeSubscription: vi.fn(async () => {}),
		processingFee: vi.fn(async () => 85),
		expireCheckout: vi.fn(async () => true),
	} satisfies PaymentProvider;
}

let provider = fakeProvider();
beforeEach(() => {
	provider = fakeProvider();
	setPaymentProvider(provider);
});

/** A paid order of 3 tickets at €25 (+ 2 shirts at €10 without tickets), tickets issued. */
async function paidOrder(startsInDays = 7) {
	const buyer = createTestUser();
	const event = createTestEvent(buyer.userId, {
		title: `Refund Event ${crypto.randomUUID()}`,
		startDate: new Date(Date.now() + startsInDays * 86400000).toISOString(),
		endDate: new Date(
			Date.now() + startsInDays * 86400000 + 7200000,
		).toISOString(),
	});
	const ticketGroup = crypto.randomUUID();
	const shirtGroup = crypto.randomUUID();
	const ticketProduct = crypto.randomUUID();
	const shirtProduct = crypto.randomUUID();
	const sqlite = openDb();
	const group = sqlite.prepare(
		"INSERT INTO inventory_groups (id, event_id, name, max_capacity, needs_ticket) VALUES (?, ?, ?, ?, ?)",
	);
	group.run(ticketGroup, event.eventId, "Tickets", 100, 1);
	group.run(shirtGroup, event.eventId, "Shirts", 100, 0);
	const product = sqlite.prepare(
		"INSERT INTO products (id, event_id, inventory_group_id, name, price, max_quantity, participant_capacity, features) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
	);
	product.run(
		ticketProduct,
		event.eventId,
		ticketGroup,
		"Pass",
		25,
		10,
		1,
		"[]",
	);
	product.run(
		shirtProduct,
		event.eventId,
		shirtGroup,
		"Shirt",
		10,
		10,
		1,
		"[]",
	);
	sqlite.close();
	cleanups.push(() => {
		const s = openDb();
		const id = event.eventId;
		s.prepare("DELETE FROM tickets WHERE event_id = ?").run(id);
		s.prepare(
			"DELETE FROM transaction_items WHERE transaction_id IN (SELECT id FROM transactions WHERE event_id = ?)",
		).run(id);
		s.prepare("DELETE FROM transactions WHERE event_id = ?").run(id);
		s.prepare("DELETE FROM payments WHERE user_id = ?").run(buyer.userId);
		s.prepare("DELETE FROM products WHERE event_id = ?").run(id);
		s.prepare("DELETE FROM inventory_groups WHERE event_id = ?").run(id);
		s.close();
		event.cleanup();
		buyer.cleanup();
	});

	const order = await transactionsService.createPending({
		eventId: event.eventId,
		userId: buyer.userId,
		items: [
			{ productId: ticketProduct, quantity: 3, unitPrice: 25 },
			{ productId: shirtProduct, quantity: 2, unitPrice: 10 },
		],
		participants: [],
	});
	const payment = await paymentsService.insert({
		moduleId: "events",
		kind: "tickets",
		refId: order.id,
		userId: buyer.userId,
		mode: "payment",
		provider: "stripe",
		amount: 9500,
		currency: "eur",
		lines: [
			{ label: "Pass", amount: 2500, quantity: 3 },
			{ label: "Shirt", amount: 1000, quantity: 2 },
		],
	});
	await transactionsService.setPaymentId(order.id, payment.id);
	await paymentsService.transition(
		payment.id,
		"pending",
		{ status: "paid", providerPaymentRef: `pi_${payment.id}` },
		new Date(),
	);
	await onTicketsPaid(info(payment.id, order.id, buyer.userId), {
		now: new Date(),
	});
	const items = await transactionsService.itemsOf(order.id);
	const itemOf = (productId: string) =>
		items.find((i) => i.productId === productId)?.id as string;
	return {
		buyerId: buyer.userId,
		orderId: order.id,
		paymentId: payment.id,
		eventId: event.eventId,
		ticketProduct,
		shirtProduct,
		ticketItem: itemOf(ticketProduct),
		shirtItem: itemOf(shirtProduct),
	};
}

function info(
	paymentId: string,
	orderId: string,
	userId: string,
	refund?: PaymentInfo["refund"],
): PaymentInfo {
	return {
		id: paymentId,
		moduleId: "events",
		kind: "tickets",
		refId: orderId,
		userId,
		status: "paid",
		mode: "payment",
		amount: 9500,
		currency: "eur",
		subjectRef: null,
		change: refund ? "refunded" : "paid",
		refundedAmount: 0,
		cancelAt: null,
		refund,
	};
}

const sold = async (id: string) =>
	(await productsService.getById(id))?.soldQuantity;
const ticketsOf = (orderId: string) =>
	ticketsService.getByTransactionId(orderId);

describe("ticket order refunds", () => {
	it("refunds chosen items once, then everything left; used tickets keep their place", async () => {
		const o = await paidOrder();
		expect(await ticketsOf(o.orderId)).toHaveLength(3);
		expect(await sold(o.ticketProduct)).toBe(3);

		const partial = {
			id: crypto.randomUUID(),
			amount: 3500,
			full: false,
			keptFee: 0,
			data: {
				items: [
					{ itemId: o.ticketItem, quantity: 1 },
					{ itemId: o.shirtItem, quantity: 1 },
				],
			},
		};
		await onTicketsRefunded(info(o.paymentId, o.orderId, o.buyerId, partial));
		// A retried handler call changes nothing.
		await onTicketsRefunded(info(o.paymentId, o.orderId, o.buyerId, partial));

		expect(await ticketsOf(o.orderId)).toHaveLength(2);
		expect(await sold(o.ticketProduct)).toBe(2);
		expect(await sold(o.shirtProduct)).toBe(1);
		let order = await transactionsService.getById(o.orderId);
		expect(order).toMatchObject({ status: "paid", refundedAmount: 35 });
		const items = await transactionsService.itemsOf(o.orderId);
		expect(items.map((i) => i.refundedQuantity).sort()).toEqual([1, 1]);

		// One ticket is used: the full refund cancels only the other one.
		const [used] = await ticketsOf(o.orderId);
		await db
			.update(tickets)
			.set({ scannedAt: new Date().toISOString() })
			.where(eq(tickets.id, used.id));
		await onTicketsRefunded(
			info(o.paymentId, o.orderId, o.buyerId, {
				id: crypto.randomUUID(),
				amount: 6000,
				full: true,
				keptFee: 0,
				data: null,
			}),
		);
		const left = await ticketsOf(o.orderId);
		expect(left.map((t) => t.id)).toEqual([used.id]);
		expect(await sold(o.ticketProduct)).toBe(1);
		expect(await sold(o.shirtProduct)).toBe(0);
		order = await transactionsService.getById(o.orderId);
		expect(order).toMatchObject({ status: "refunded", refundedAmount: 95 });
	});

	it("records a partial refund made at the provider without touching items", async () => {
		const o = await paidOrder();
		await onTicketsRefunded(
			info(o.paymentId, o.orderId, o.buyerId, {
				id: crypto.randomUUID(),
				amount: 500,
				full: false,
				keptFee: 0,
				data: null,
			}),
		);
		expect(await transactionsService.getById(o.orderId)).toMatchObject({
			status: "paid",
			refundedAmount: 5,
		});
		expect(await ticketsOf(o.orderId)).toHaveLength(3);
	});

	it("refunds the whole order minus the processing fee: every unused ticket goes", async () => {
		const o = await paidOrder();
		await onTicketsRefunded(
			info(o.paymentId, o.orderId, o.buyerId, {
				id: crypto.randomUUID(),
				amount: 9500 - 85,
				full: false,
				keptFee: 85,
				data: null,
			}),
		);
		expect(await ticketsOf(o.orderId)).toHaveLength(0);
		expect(await sold(o.ticketProduct)).toBe(0);
		expect(await sold(o.shirtProduct)).toBe(0);
		expect(await transactionsService.getById(o.orderId)).toMatchObject({
			status: "refunded",
			refundedAmount: 94.15,
		});
	});

	it("asks the provider for the items' prices and refuses more than is left", async () => {
		const o = await paidOrder();
		const order = await transactionsService.getById(o.orderId);
		if (!order) throw new Error("order missing");
		expect(
			(await orderRefundsService.refundableItems(order)).map((r) => [
				r.itemId,
				r.quantity,
			]),
		).toEqual(
			expect.arrayContaining([
				[o.ticketItem, 3],
				[o.shirtItem, 2],
			]),
		);
		await orderRefundsService.refund(
			order,
			[
				{ itemId: o.ticketItem, quantity: 2 },
				{ itemId: o.shirtItem, quantity: 0 },
			],
			o.buyerId,
		);
		expect(provider.refund).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ amount: 5000 }),
		);
		const [refund] = await paymentsService.refundsOf(o.paymentId);
		expect(refund.data).toEqual({
			items: [{ itemId: o.ticketItem, quantity: 2 }],
		});
		await expect(
			orderRefundsService.refund(
				order,
				[{ itemId: o.shirtItem, quantity: 3 }],
				o.buyerId,
			),
		).rejects.toBeInstanceOf(PaymentActionError);
		await expect(
			orderRefundsService.refund(order, [], o.buyerId),
		).rejects.toBeInstanceOf(PaymentActionError);
	});

	it("lets the buyer refund within the window only (hours after buying, before the start, nothing scanned)", async () => {
		const o = await paidOrder();
		const order = await transactionsService.getById(o.orderId);
		if (!order) throw new Error("order missing");
		const now = new Date();
		const until = await orderRefundsService.selfRefundUntil(order, now);
		expect(until).toBe(
			new Date(
				new Date(order.paymentDate).getTime() + 24 * 3600_000,
			).toISOString(),
		);
		// After the window.
		expect(
			await orderRefundsService.selfRefundUntil(
				order,
				new Date(now.getTime() + 25 * 3600_000),
			),
		).toBeNull();
		// A ticket was scanned.
		const [first] = await ticketsOf(o.orderId);
		await db
			.update(tickets)
			.set({ scannedAt: now.toISOString() })
			.where(eq(tickets.id, first.id));
		expect(await orderRefundsService.selfRefundUntil(order, now)).toBeNull();

		// An event that starts in 2 hours: the window closes at the start.
		const soon = await paidOrder(2 / 24);
		const soonOrder = await transactionsService.getById(soon.orderId);
		if (!soonOrder) throw new Error("order missing");
		const soonUntil = await orderRefundsService.selfRefundUntil(soonOrder, now);
		expect(new Date(soonUntil ?? 0).getTime()).toBeLessThan(
			now.getTime() + 3 * 3600_000,
		);
		// A refunded order cannot be refunded again.
		await db
			.update(paymentsTable)
			.set({ status: "refunded" })
			.where(eq(paymentsTable.id, soon.paymentId));
		expect(
			await orderRefundsService.selfRefundUntil(soonOrder, now),
		).toBeNull();
	});
});
