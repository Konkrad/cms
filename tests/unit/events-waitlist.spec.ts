import crypto from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { participationService } from "~/modules/events/services/participation";
import { runSalesOpenNotices } from "~/modules/events/waitlist";
import { createTestEvent, createTestUser, openDb } from "./helpers";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const cleanups: Array<() => void> = [];
afterAll(() => {
	for (const c of cleanups.reverse()) c();
});

function user() {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	return u.userId;
}

/** An upcoming event with one ticket group whose sales start `salesStartMs` from now. */
function upcomingEvent(organiser: string, salesStartMs: number) {
	const e = createTestEvent(organiser, {
		startDate: new Date(Date.now() + 10 * DAY).toISOString(),
		endDate: new Date(Date.now() + 10 * DAY + 2 * HOUR).toISOString(),
	});
	const groupId = crypto.randomUUID();
	const db = openDb();
	db.prepare(
		`INSERT INTO inventory_groups (id, event_id, name, max_capacity, needs_ticket, sales_start_date)
     VALUES (?, ?, ?, ?, ?, ?)`,
	).run(
		groupId,
		e.eventId,
		"General",
		100,
		1,
		new Date(Date.now() + salesStartMs).toISOString(),
	);
	db.close();
	cleanups.push(() => {
		const db2 = openDb();
		db2.prepare("DELETE FROM transactions WHERE event_id = ?").run(e.eventId);
		db2.prepare("DELETE FROM inventory_groups WHERE id = ?").run(groupId);
		db2.close();
		e.cleanup();
	});
	return e.eventId;
}

function order(eventId: string, userId: string, status: string) {
	const db = openDb();
	db.prepare(
		`INSERT INTO transactions (id, user_id, event_id, total_amount, transaction_fee, status)
     VALUES (?, ?, ?, 10, 0, ?)`,
	).run(crypto.randomUUID(), userId, eventId, status);
	db.close();
}

/** Who was told about this event (recipient ids of queued `events.sales-open` rows). */
function told(eventId: string): string[] {
	const db = openDb();
	const rows = db
		.prepare(
			"SELECT recipient_user_id AS userId, data FROM notification_outbox WHERE notification_id = 'events.sales-open'",
		)
		.all() as Array<{ userId: string; data: string }>;
	db.close();
	return rows
		.filter(
			(r) => (JSON.parse(r.data) as { eventId: string }).eventId === eventId,
		)
		.map((r) => r.userId)
		.sort();
}

describe("waitlist: ticket sales open", () => {
	it("tells everyone with a yes or maybe and no order, once per event", async () => {
		const organiser = user();
		const waiting = user();
		const sure = user();
		const bought = user();
		const abandoned = user();
		const declined = user();
		const eventId = upcomingEvent(organiser, -HOUR);

		await participationService.upsert(waiting, eventId, "maybe");
		await participationService.upsert(sure, eventId, "yes");
		await participationService.upsert(bought, eventId, "maybe");
		order(eventId, bought, "paid");
		await participationService.upsert(abandoned, eventId, "maybe");
		order(eventId, abandoned, "canceled");
		await participationService.upsert(declined, eventId, "no");

		const first = await runSalesOpenNotices({ now: new Date() });
		expect(first.find((r) => r.eventId === eventId)?.notified).toBe(3);
		expect(told(eventId)).toEqual([waiting, sure, abandoned].sort());

		// The next run does not tell them again.
		const second = await runSalesOpenNotices({ now: new Date() });
		expect(second.find((r) => r.eventId === eventId)).toBeUndefined();
		expect(told(eventId)).toHaveLength(3);
	});

	it("skips sales that have not opened yet or opened long before", async () => {
		const organiser = user();
		const person = user();
		const later = upcomingEvent(organiser, DAY);
		const longAgo = upcomingEvent(organiser, -3 * DAY);
		await participationService.upsert(person, later, "maybe");
		await participationService.upsert(person, longAgo, "maybe");

		const run = await runSalesOpenNotices({ now: new Date() });
		expect(run.map((r) => r.eventId)).not.toContain(later);
		expect(run.map((r) => r.eventId)).not.toContain(longAgo);
		expect(told(later)).toEqual([]);
		expect(told(longAgo)).toEqual([]);
	});
});
