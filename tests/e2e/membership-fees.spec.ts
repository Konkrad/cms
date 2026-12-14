/**
 * Membership fees (#125): a member joins (subscription checkout at stripe-mock, the result by a
 * signed webhook), holds the tier while it runs, cancels at the end of the period and keeps it
 * after all. The e2e server offers €60 a year for full membership (playwright.config.ts).
 */
import Stripe from "stripe";
import {
	createUserSession,
	expect,
	openDb,
	requireModules,
	test,
} from "../fixtures";

requireModules("membership-fees");

function subscriptionOf(userId: string) {
	const db = openDb();
	const row = db
		.prepare(
			"SELECT id, status, payment_id AS paymentId FROM membership_subscriptions WHERE user_id = ? ORDER BY created_at DESC",
		)
		.get(userId) as
		| { id: string; status: string; paymentId: string | null }
		| undefined;
	db.close();
	return row;
}

function tierOf(userId: string) {
	const db = openDb();
	const row = db
		.prepare("SELECT tier FROM user_memberships WHERE user_id = ?")
		.get(userId) as { tier: string } | undefined;
	db.close();
	return row?.tier ?? null;
}

/** Stripe's signed "checkout completed" for a subscription checkout. */
function signedSubscriptionCheckout(paymentId: string) {
	const data = JSON.stringify({
		id: `evt_e2e_${crypto.randomUUID().replaceAll("-", "")}`,
		object: "event",
		type: "checkout.session.completed",
		data: {
			object: {
				id: `cs_e2e_${paymentId.replaceAll("-", "")}`,
				object: "checkout.session",
				client_reference_id: paymentId,
				metadata: { paymentId },
				mode: "subscription",
				payment_status: "paid",
				subscription: `sub_e2e_${paymentId.replaceAll("-", "")}`,
			},
		},
	});
	return {
		data,
		headers: {
			"Content-Type": "application/json",
			"Stripe-Signature": Stripe.webhooks.generateTestHeaderString({
				payload: data,
				secret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
			}),
		},
	};
}

test("a member joins, cancels at the end of the period and keeps the membership after all", async ({
	browser,
	request,
}) => {
	const member = createUserSession("user", "fee");
	const ctx = await browser.newContext();
	await ctx.addCookies([
		{
			name: "session",
			value: member.sessionToken,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
	const page = await ctx.newPage();
	// stripe-mock answers with a checkout.stripe.com URL: keep the browser here.
	await page.route("https://checkout.stripe.com/**", (route) =>
		route.fulfill({ status: 200, body: "stripe checkout" }),
	);
	try {
		await page.goto("/membership");
		await expect(
			page.getByRole("heading", { name: "Full membership" }),
		).toBeVisible();
		await expect(
			page.getByText("€60.00 per year", { exact: true }),
		).toBeVisible();
		await page.getByTestId("membership-join").click();
		await page.waitForURL("https://checkout.stripe.com/**");

		const pending = subscriptionOf(member.userId);
		expect(pending?.status).toBe("pending");
		const res = await request.post(
			"/api/payments/webhook/stripe",
			signedSubscriptionCheckout(pending?.paymentId ?? ""),
		);
		expect(res.status()).toBe(200);
		await expect
			.poll(() => subscriptionOf(member.userId)?.status, { timeout: 15_000 })
			.toBe("active");
		expect(tierOf(member.userId)).toBe("full");

		await page.goto(`/membership?payment=${pending?.paymentId}`);
		await expect(page.getByTestId("membership-state-active")).toBeVisible();
		await page.getByTestId("membership-cancel").click();
		await page.getByTestId("membership-cancel-confirm").click();
		await expect(page.getByTestId("membership-state-canceling")).toBeVisible();
		await expect(page.getByTestId("membership-state-canceling")).toContainText(
			"It ends on",
		);
		// Still a member until the end of the period.
		expect(tierOf(member.userId)).toBe("full");

		await page.getByTestId("membership-resume").click();
		await expect(page.getByTestId("membership-state-active")).toBeVisible();
	} finally {
		await ctx.close();
		const db = openDb();
		db.prepare("DELETE FROM membership_subscriptions WHERE user_id = ?").run(
			member.userId,
		);
		db.prepare(
			"DELETE FROM payment_events WHERE payment_id IN (SELECT id FROM payments WHERE user_id = ?)",
		).run(member.userId);
		db.prepare("DELETE FROM payments WHERE user_id = ?").run(member.userId);
		db.close();
		member.cleanup();
	}
});
