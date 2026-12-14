import { afterAll, describe, expect, it } from "vitest";
import { donations, MAX_DONATION } from "~/core/payments/donations";
import { paymentsService } from "~/core/payments/payments.service";
import { createTestUser, openDb } from "./helpers";

const ids: string[] = [];
const user = createTestUser();
afterAll(() => {
	const db = openDb();
	for (const id of ids) db.prepare("DELETE FROM payments WHERE id = ?").run(id);
	db.close();
	user.cleanup();
});

describe("donations", () => {
	it("suggests 5 by default, in minor units", () => {
		expect(donations.suggested()).toBe(500);
	});

	it("accepts whole minor units from 0 to the maximum only", () => {
		expect(donations.parse(0)).toBe(0);
		expect(donations.parse("750")).toBe(750);
		expect(donations.parse(MAX_DONATION)).toBe(MAX_DONATION);
		expect(donations.parse(MAX_DONATION + 1)).toBeNull();
		expect(donations.parse(-1)).toBeNull();
		expect(donations.parse(1.5)).toBeNull();
		expect(donations.parse("abc")).toBeNull();
	});

	it("is a marked line, summed apart from the rest", () => {
		const lines = [
			{ label: "Ticket", amount: 1500, quantity: 2 },
			donations.line(700),
		];
		expect(lines[1]).toEqual({
			label: "Donation",
			amount: 700,
			quantity: 1,
			donation: true,
		});
		expect(donations.amountOf(lines)).toBe(700);
	});
});

describe("donations in the admin payments list", () => {
	async function payment(
		lines: Parameters<typeof paymentsService.insert>[0]["lines"],
		paid: boolean,
	) {
		const row = await paymentsService.insert({
			moduleId: "donations",
			kind: "donation",
			refId: crypto.randomUUID(),
			userId: user.userId,
			mode: "payment",
			provider: "fake",
			amount: lines.reduce((s, l) => s + l.amount * l.quantity, 0),
			currency: "eur",
			lines,
			expiresAt: new Date(Date.now() + 60_000).toISOString(),
		});
		ids.push(row.id);
		if (paid) {
			const db = openDb();
			db.prepare("UPDATE payments SET status = 'paid' WHERE id = ?").run(
				row.id,
			);
			db.close();
		}
		return row.id;
	}

	it("filters payments with a donation and totals the paid donations", async () => {
		const before =
			(await paymentsService.paidDonations("donations")).get("eur") ?? 0;
		const withDonation = await payment(
			[{ label: "Ticket", amount: 1000, quantity: 1 }, donations.line(300)],
			true,
		);
		const withoutDonation = await payment(
			[{ label: "Ticket", amount: 1000, quantity: 1 }],
			true,
		);
		await payment([donations.line(900)], false);

		const { rows } = await paymentsService.listForAdmin(
			{ donations: true },
			{ limit: 500, offset: 0 },
		);
		const listed = rows.map((r) => r.id);
		expect(listed).toContain(withDonation);
		expect(listed).not.toContain(withoutDonation);
		expect((await paymentsService.paidDonations("donations")).get("eur")).toBe(
			before + 300,
		);
	});
});
