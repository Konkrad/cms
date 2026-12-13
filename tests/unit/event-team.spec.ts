import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { teamService } from "~/modules/events/services/team";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

const cleanups: Array<() => void> = [];

afterEach(() => {
	for (const c of cleanups.splice(0).reverse()) c();
});

function user(): string {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	return u.userId;
}

/** An event with one ticket type ("Standard") in a ticket group of `capacity` places. */
function eventWithTickets(creator: string, capacity: number) {
	const db = openDb();
	const eventId = crypto.randomUUID();
	const groupId = crypto.randomUUID();
	const productId = crypto.randomUUID();
	const start = new Date(Date.now() + 7 * 86400000).toISOString();
	db.prepare(
		`INSERT INTO events (id, slug, title, body, start_date, end_date, location_type, user_id, scope_id, visibility)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
	).run(
		eventId,
		eventId,
		"Team Event",
		"<p>test</p>",
		start,
		start,
		"online",
		creator,
		ensureRootScope(),
		"public",
	);
	db.prepare(
		`INSERT INTO inventory_groups (id, event_id, name, max_capacity, needs_ticket)
     VALUES (?, ?, ?, ?, 1)`,
	).run(groupId, eventId, "Hall", capacity);
	db.prepare(
		`INSERT INTO products (id, event_id, inventory_group_id, name, price, max_quantity, participant_capacity, features)
     VALUES (?, ?, ?, ?, 25, 0, 1, '[]')`,
	).run(productId, eventId, groupId, "Standard");
	db.close();
	cleanups.push(() => {
		const d = openDb();
		d.prepare("DELETE FROM event_organizers WHERE event_id = ?").run(eventId);
		d.prepare("DELETE FROM tickets WHERE event_id = ?").run(eventId);
		d.prepare("DELETE FROM transactions WHERE event_id = ?").run(eventId);
		d.prepare("DELETE FROM products WHERE event_id = ?").run(eventId);
		d.prepare("DELETE FROM inventory_groups WHERE event_id = ?").run(eventId);
		d.prepare("DELETE FROM events WHERE id = ?").run(eventId);
		d.close();
	});
	return { eventId, productId };
}

function ticketsOf(eventId: string, userId: string) {
	const db = openDb();
	const rows = db
		.prepare(
			"SELECT id, scanned_at FROM tickets WHERE event_id = ? AND buyer_id = ?",
		)
		.all(eventId, userId) as { id: string; scanned_at: string | null }[];
	db.close();
	return rows;
}

const typeOf = async (eventId: string) =>
	(await teamService.ticketTypes(eventId))[0];

describe("event team", () => {
	it("gives a team ticket that uses a place of its ticket type, and takes it back", async () => {
		const creator = user();
		const volunteer = user();
		const { eventId, productId } = eventWithTickets(creator, 2);

		expect(
			await teamService.add(
				eventId,
				volunteer,
				creator,
				"volunteer",
				productId,
			),
		).toBeNull();
		expect(ticketsOf(eventId, volunteer)).toHaveLength(1);
		expect(await typeOf(eventId)).toMatchObject({ left: 1, team: 1 });

		await teamService.remove(eventId, volunteer);
		expect(ticketsOf(eventId, volunteer)).toHaveLength(0);
		expect(await typeOf(eventId)).toMatchObject({ left: 2, team: 0 });
	});

	it("refuses a team ticket when the ticket group is full", async () => {
		const creator = user();
		const [a, b] = [user(), user()];
		const { eventId, productId } = eventWithTickets(creator, 1);

		await teamService.add(eventId, a, creator, "crew", productId);
		expect(await teamService.add(eventId, b, creator, "crew", productId)).toBe(
			"full",
		);
		expect(ticketsOf(eventId, b)).toHaveLength(0);
		// Without a ticket they still join the team.
		expect(await teamService.add(eventId, b, creator, "crew")).toBeNull();
		// Both were added in the same moment, so their order is not fixed.
		expect((await teamService.list(eventId)).map((m) => m.id).sort()).toEqual(
			[a, b].sort(),
		);
	});

	it("never gives a ticket type of another event or a second ticket", async () => {
		const creator = user();
		const speaker = user();
		const own = eventWithTickets(creator, 5);
		const other = eventWithTickets(creator, 5);

		expect(
			await teamService.add(
				own.eventId,
				speaker,
				creator,
				"speaker",
				other.productId,
			),
		).toBe("unknownProduct");

		await teamService.add(
			own.eventId,
			speaker,
			creator,
			"speaker",
			own.productId,
		);
		// A role change with a ticket type again keeps the one ticket.
		await teamService.add(
			own.eventId,
			speaker,
			creator,
			"organiser",
			own.productId,
		);
		expect(ticketsOf(own.eventId, speaker)).toHaveLength(1);
		expect(await typeOf(own.eventId)).toMatchObject({ left: 4, team: 1 });
		expect((await teamService.list(own.eventId))[0].role).toBe("organiser");
	});

	it("keeps a scanned team ticket when the person leaves the team", async () => {
		const creator = user();
		const volunteer = user();
		const { eventId, productId } = eventWithTickets(creator, 3);
		await teamService.add(eventId, volunteer, creator, "volunteer", productId);
		const db = openDb();
		db.prepare("UPDATE tickets SET scanned_at = ? WHERE event_id = ?").run(
			new Date().toISOString(),
			eventId,
		);
		db.close();

		await teamService.remove(eventId, volunteer);
		expect(ticketsOf(eventId, volunteer)).toHaveLength(1);
		expect(await teamService.list(eventId)).toEqual([]);
	});
});
