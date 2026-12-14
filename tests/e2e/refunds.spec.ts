/**
 * Refunds (#124, #74): the buyer cancels a paid order on their tickets page within the
 * self-refund window, and a platform admin refunds one ticket of an order on the event's Orders
 * tab. The refund goes to the provider (stripe-mock); the order changes when the events module's
 * handler runs from the queue.
 */
import type { Browser } from "@playwright/test";
import {
	confirmInDialog,
	createPendingTicketPaymentInDb,
	createTestEventWithProduct,
	createUserSession,
	expect,
	getPaymentById,
	openDb,
	requireModules,
	test,
} from "../fixtures";
import { signedCheckoutEvent } from "../utils/stripe-webhook";

requireModules("events");

async function pageAs(
	browser: Browser,
	session: ReturnType<typeof createUserSession>,
) {
	const ctx = await browser.newContext();
	await ctx.addCookies([
		{
			name: "session",
			value: session.sessionToken,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
	return { ctx, page: await ctx.newPage() };
}

function orderOf(paymentId: string) {
	const db = openDb();
	const row = db
		.prepare(
			"SELECT status, refunded_amount AS refundedAmount FROM transactions WHERE payment_id = ?",
		)
		.get(paymentId) as { status: string; refundedAmount: number } | undefined;
	const tickets = db
		.prepare(
			"SELECT COUNT(*) AS n FROM tickets WHERE transaction_id IN (SELECT id FROM transactions WHERE payment_id = ?)",
		)
		.get(paymentId) as { n: number };
	db.close();
	return { ...row, tickets: tickets.n };
}

function cleanupRefunds(paymentId: string) {
	const db = openDb();
	db.prepare("DELETE FROM payment_refunds WHERE payment_id = ?").run(paymentId);
	db.close();
}

test.describe("Refunds", () => {
	test("the buyer cancels a paid order within the window and gets the money back", async ({
		browser,
		request,
	}) => {
		const buyer = createUserSession("user", "refund-self");
		const ev = createTestEventWithProduct({
			ownerId: buyer.userId,
			title: `Self Refund Event ${Date.now()}`,
		});
		const order = createPendingTicketPaymentInDb({
			buyerId: buyer.userId,
			eventId: ev.eventId,
			productId: ev.productId,
			unitPrice: 12,
			quantity: 2,
		});
		const { ctx, page } = await pageAs(browser, buyer);
		try {
			const res = await request.post(
				"/api/payments/webhook/stripe",
				signedCheckoutEvent(order.paymentId),
			);
			expect(res.status()).toBe(200);
			await expect
				.poll(() => orderOf(order.paymentId).tickets, { timeout: 15_000 })
				.toBe(2);

			await page.goto("/profile/tickets");
			const box = page.getByTestId("purchase-refund");
			await expect(box).toContainText("You can cancel this order until");
			await box.getByTestId("purchase-refund-start").click();
			await expect(box).toContainText("get €24.00 back");
			await box.getByTestId("purchase-refund-confirm").click();
			await expect(page.getByTestId("purchase-refund-requested")).toBeVisible();

			await expect
				.poll(() => getPaymentById(order.paymentId)?.status)
				.toBe("refunded");
			await expect
				.poll(() => orderOf(order.paymentId), { timeout: 15_000 })
				.toMatchObject({ status: "refunded", refundedAmount: 24, tickets: 0 });
			await page.reload();
			await expect(page.getByTestId("purchase-refunded")).toHaveText(
				"Refunded",
			);
			await expect(page.getByTestId("purchase-refund")).toHaveCount(0);
		} finally {
			await ctx.close();
			cleanupRefunds(order.paymentId);
			order.cleanup();
			ev.cleanup();
			buyer.cleanup();
		}
	});

	test("a platform admin refunds one ticket of an order on the Orders tab, then the rest minus the fee", async ({
		adminPage: page,
		request,
	}) => {
		const buyer = createUserSession("user", "refund-part", {
			name: "Rita",
			familyName: "Refund",
		});
		const ev = createTestEventWithProduct({
			ownerId: buyer.userId,
			title: `Partial Refund Event ${Date.now()}`,
		});
		const order = createPendingTicketPaymentInDb({
			buyerId: buyer.userId,
			eventId: ev.eventId,
			productId: ev.productId,
			unitPrice: 10,
			quantity: 3,
		});
		try {
			await request.post(
				"/api/payments/webhook/stripe",
				signedCheckoutEvent(order.paymentId),
			);
			await expect
				.poll(() => orderOf(order.paymentId).tickets, { timeout: 15_000 })
				.toBe(3);

			await page.goto(`/admin/root/events/${ev.eventId}/orders`);
			await page.getByText("Rita Refund").click();
			const refund = page.getByTestId("order-refund");
			await refund.getByTestId("refund-quantity").fill("1");
			await refund.getByTestId("refund-items").click();
			await confirmInDialog(page);

			await expect
				.poll(() => getPaymentById(order.paymentId)?.status)
				.toBe("partially_refunded");
			await expect
				.poll(() => orderOf(order.paymentId), { timeout: 15_000 })
				.toMatchObject({ status: "paid", refundedAmount: 10, tickets: 2 });
			await page.reload();
			await expect(page.getByTestId("order-refunded")).toHaveText(
				"€10.00 refunded",
			);

			// The rest minus the processing fee (stripe-mock reports a fee of 0).
			await page.getByText("Rita Refund").click();
			await page.getByTestId("refund-order-minus-fee").click();
			await confirmInDialog(page);
			await expect
				.poll(() => orderOf(order.paymentId), { timeout: 15_000 })
				.toMatchObject({ status: "refunded", refundedAmount: 30, tickets: 0 });
		} finally {
			cleanupRefunds(order.paymentId);
			order.cleanup();
			ev.cleanup();
			buyer.cleanup();
		}
	});
});
