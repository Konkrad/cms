/**
 * Event capacity is never oversold (#133): a checkout holds its places until it is paid,
 * fails or expires; a late payment for places that are gone is refunded and the buyer told.
 */
import crypto from "crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "~/core/db/connection";
import { notificationOutbox } from "~/core/notifications/schema";
import { applyPaymentChange } from "~/core/payments/payments";
import { paymentsService } from "~/core/payments/payments.service";
import { resolveHandlerCall } from "~/core/registry/handlers";
import { processHandlerCallsOnce } from "~/core/scheduler/handler-calls";
import { onTicketsPaid } from "~/modules/events/payments";
import { products } from "~/modules/events/schema/products";
import {
	CapacityError,
	capacityService,
} from "~/modules/events/services/capacity";
import { startTicketPayment } from "~/modules/events/services/ticket-checkout";
import { ticketsService } from "~/modules/events/services/tickets";
import { transactionsService } from "~/modules/events/services/transactions";
import { createTestEvent, createTestUser, openDb } from "./helpers";

/** An event whose one ticket type shares a pool of `places`. */
function eventWithPlaces(ownerId: string, places: number) {
	const event = createTestEvent(ownerId, {
		title: `Capacity ${crypto.randomUUID()}`,
		startDate: new Date(Date.now() + 7 * 86400000).toISOString(),
		endDate: new Date(Date.now() + 7 * 86400000 + 7200000).toISOString(),
	});
	const groupId = crypto.randomUUID();
	const productId = crypto.randomUUID();
	const sqlite = openDb();
	sqlite
		.prepare(
			"INSERT INTO inventory_groups (id, event_id, name, max_capacity, needs_ticket) VALUES (?, ?, ?, ?, ?)",
		)
		.run(groupId, event.eventId, "General", places, 1);
	sqlite
		.prepare(
			"INSERT INTO products (id, event_id, inventory_group_id, name, price, max_quantity, participant_capacity, features) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		)
		.run(productId, event.eventId, groupId, "Seat", 20, 0, 1, "[]");
	sqlite.close();
	return { eventId: event.eventId, productId };
}

async function places(productId: string) {
	const [row] = await db
		.select({ sold: products.soldQuantity, held: products.heldQuantity })
		.from(products)
		.where(eq(products.id, productId));
	return row;
}

function checkout(eventId: string, productId: string, userId: string) {
	return startTicketPayment({
		eventId,
		eventUrl: "/events/capacity",
		userId,
		items: [{ productId, quantity: 1, participantUnits: [] }],
	});
}

/** Applies a provider change to the payment and runs the handlers it queued. */
async function change(
	paymentId: string,
	what: "paid" | "expired",
	now = new Date(),
) {
	const payment = await paymentsService.getById(paymentId);
	if (!payment) throw new Error("no payment");
	await applyPaymentChange(payment, what, { providerEventId: null }, now);
	// Twice: a refund queues `onRefunded`, which runs on the next pass.
	for (let i = 0; i < 2; i++)
		await processHandlerCallsOnce(
			resolveHandlerCall,
			new Date(now.getTime() + 60_000),
		);
}

async function orderOf(paymentId: string) {
	const payment = await paymentsService.getById(paymentId);
	return transactionsService.getById(payment?.refId ?? "");
}

beforeEach(async () => {
	await db.delete(notificationOutbox);
});

describe("ticket capacity (#133)", () => {
	it("two buyers racing for the last place: only one checkout starts", async () => {
		const a = createTestUser();
		const b = createTestUser();
		const { eventId, productId } = eventWithPlaces(a.userId, 1);

		const results = await Promise.allSettled([
			checkout(eventId, productId, a.userId),
			checkout(eventId, productId, b.userId),
		]);
		const started = results.filter((r) => r.status === "fulfilled");
		const refused = results.filter((r) => r.status === "rejected");
		expect(started).toHaveLength(1);
		expect(refused).toHaveLength(1);
		expect((refused[0] as PromiseRejectedResult).reason).toBeInstanceOf(
			CapacityError,
		);
		expect(await places(productId)).toEqual({ sold: 0, held: 1 });

		// Paid: the held place becomes sold and the ticket is issued.
		const { value } = started[0] as PromiseFulfilledResult<{
			paymentId: string;
		}>;
		await change(value.paymentId, "paid");
		const order = await orderOf(value.paymentId);
		expect(order?.status).toBe("paid");
		expect(await places(productId)).toEqual({ sold: 1, held: 0 });
		expect(
			await ticketsService.getByTransactionId(order?.id ?? ""),
		).toHaveLength(1);
	});

	it("an expired checkout frees its place for the next buyer", async () => {
		const a = createTestUser();
		const b = createTestUser();
		const { eventId, productId } = eventWithPlaces(a.userId, 1);

		const first = await checkout(eventId, productId, a.userId);
		await expect(checkout(eventId, productId, b.userId)).rejects.toThrow(
			CapacityError,
		);
		await change(first.paymentId, "expired");
		expect((await orderOf(first.paymentId))?.status).toBe("canceled");
		expect(await places(productId)).toEqual({ sold: 0, held: 0 });

		await checkout(eventId, productId, b.userId);
		expect(await places(productId)).toEqual({ sold: 0, held: 1 });
	});

	it("a late payment for a place taken meanwhile is refunded and the buyer told", async () => {
		const a = createTestUser();
		const b = createTestUser();
		const { eventId, productId } = eventWithPlaces(a.userId, 1);

		// A's checkout expires; B takes and pays the last place.
		const late = await checkout(eventId, productId, a.userId);
		await change(late.paymentId, "expired");
		const onTime = await checkout(eventId, productId, b.userId);
		await change(onTime.paymentId, "paid");
		expect(await places(productId)).toEqual({ sold: 1, held: 0 });
		await db.delete(notificationOutbox);

		// A's bank transfer confirms days later.
		await change(late.paymentId, "paid");
		const order = await orderOf(late.paymentId);
		expect(order?.status).toBe("refunded");
		expect(
			await ticketsService.getByTransactionId(order?.id ?? ""),
		).toHaveLength(0);
		expect((await paymentsService.getById(late.paymentId))?.status).toBe(
			"refunded",
		);
		expect(await places(productId)).toEqual({ sold: 1, held: 0 });

		// Core's receipt (the money was taken), the explanation that it is refunded and
		// core's refund notice.
		const sent = await db.select().from(notificationOutbox);
		expect(sent.map((n) => n.notificationId).sort()).toEqual([
			"events.tickets-refused",
			"payments.receipt",
			"payments.refunded",
		]);
		expect(
			sent.find((n) => n.notificationId === "events.tickets-refused"),
		).toMatchObject({
			recipientUserId: a.userId,
			data: { eventId, transactionId: order?.id },
		});

		// A retried handler queues nothing new and leaves the refund alone.
		await db.delete(notificationOutbox);
		const payment = await paymentsService.getById(late.paymentId);
		await onTicketsPaid(
			{ ...(payment as NonNullable<typeof payment>), change: "paid" },
			{ now: new Date() },
		);
		expect(await db.select().from(notificationOutbox)).toHaveLength(0);
		expect((await orderOf(late.paymentId))?.status).toBe("refunded");
	});

	it("a late payment still gets its place while one is free", async () => {
		const a = createTestUser();
		const { eventId, productId } = eventWithPlaces(a.userId, 2);

		const late = await checkout(eventId, productId, a.userId);
		await change(late.paymentId, "expired");
		await change(late.paymentId, "paid");
		const order = await orderOf(late.paymentId);
		expect(order?.status).toBe("paid");
		expect(await places(productId)).toEqual({ sold: 1, held: 0 });
		expect(
			await ticketsService.getByTransactionId(order?.id ?? ""),
		).toHaveLength(1);
	});

	it("free orders take their places at once and never beyond the pool", async () => {
		const a = createTestUser();
		const { productId } = eventWithPlaces(a.userId, 2);

		capacityService.claimSold([{ productId, quantity: 2 }]);
		expect(() =>
			capacityService.claimSold([{ productId, quantity: 1 }]),
		).toThrow(CapacityError);
		expect(await places(productId)).toEqual({ sold: 2, held: 0 });
	});
});
