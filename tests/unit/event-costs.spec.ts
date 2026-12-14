import { afterAll, describe, expect, it } from "vitest";
import { eventCostsService } from "~/modules/events/services/costs";
import { createTestEvent, createTestUser, openDb } from "./helpers";

const cleanups: Array<() => void> = [];
afterAll(() => {
	for (const c of cleanups.reverse()) c();
});

/** A paid (or refunded) order of `quantity` tickets at `price`. */
function order(
	eventId: string,
	buyerId: string,
	price: number,
	quantity: number,
	status = "paid",
) {
	const db = openDb();
	const groupId = crypto.randomUUID();
	const productId = crypto.randomUUID();
	const transactionId = crypto.randomUUID();
	db.prepare(
		"INSERT INTO inventory_groups (id, event_id, name, max_capacity, needs_ticket) VALUES (?, ?, ?, ?, ?)",
	).run(groupId, eventId, "General", 100, 1);
	db.prepare(
		"INSERT INTO products (id, event_id, inventory_group_id, name, price, max_quantity, participant_capacity, features) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
	).run(productId, eventId, groupId, "Ticket", price, 10, 1, "[]");
	db.prepare(
		"INSERT INTO transactions (id, user_id, event_id, total_amount, transaction_fee, status) VALUES (?, ?, ?, ?, 0, ?)",
	).run(transactionId, buyerId, eventId, price * quantity, status);
	db.prepare(
		"INSERT INTO transaction_items (id, transaction_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?, ?)",
	).run(crypto.randomUUID(), transactionId, productId, quantity, price);
	db.close();
	cleanups.push(() => {
		const db2 = openDb();
		db2
			.prepare("DELETE FROM transaction_items WHERE transaction_id = ?")
			.run(transactionId);
		db2.prepare("DELETE FROM transactions WHERE id = ?").run(transactionId);
		db2.prepare("DELETE FROM products WHERE id = ?").run(productId);
		db2.prepare("DELETE FROM inventory_groups WHERE id = ?").run(groupId);
		db2.close();
	});
}

describe("event cost report", () => {
	it("lists costs and sets them against paid income", async () => {
		const user = createTestUser();
		cleanups.push(user.cleanup);
		const event = createTestEvent(user.userId);
		cleanups.push(event.cleanup);
		cleanups.push(() => {
			const db = openDb();
			db.prepare("DELETE FROM event_costs WHERE event_id = ?").run(
				event.eventId,
			);
			db.close();
		});
		order(event.eventId, user.userId, 12.5, 2);
		order(event.eventId, user.userId, 99, 1, "refunded");

		await eventCostsService.add({
			eventId: event.eventId,
			category: "venue",
			description: "Room",
			amount: 20.1,
			createdBy: user.userId,
		});
		const food = await eventCostsService.add({
			eventId: event.eventId,
			category: "food",
			description: "Pizza",
			amount: 0.2,
			createdBy: user.userId,
		});

		expect(
			(await eventCostsService.list(event.eventId)).map((c) => c.description),
		).toEqual(["Room", "Pizza"]);
		expect(await eventCostsService.totals([event.eventId])).toEqual({
			income: 25,
			costs: 20.3,
			balance: 4.7,
			eventsWithCosts: 1,
		});

		// A cost is removed only through its own event.
		expect(await eventCostsService.remove(crypto.randomUUID(), food.id)).toBe(
			false,
		);
		expect(await eventCostsService.remove(event.eventId, food.id)).toBe(true);
		expect((await eventCostsService.totals([event.eventId])).costs).toBe(20.1);
	});

	it("is zero without events", async () => {
		expect(await eventCostsService.totals([])).toEqual({
			income: 0,
			costs: 0,
			balance: 0,
			eventsWithCosts: 0,
		});
	});
});
