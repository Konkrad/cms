import crypto from "node:crypto";
import {
	createDbSession,
	getPaymentsBySubject,
	getUserIdByEmail,
	openDb,
	test,
} from "../../tests/fixtures";
import { signedCheckoutEvent } from "../../tests/utils/stripe-webhook";
import {
	glideCheck,
	glideClick,
	glideFill,
	injectCursor,
	smoothScrollIntoView,
} from "./cursor";
import { beat } from "./pace";
import { closeAndSaveVideo } from "./video";

const EVENT_TITLE = "Class of 2016 Reunion Dinner";
const PRODUCT_NAME = "Reunion Dinner Ticket";

/** A plain stand-in for the provider's hosted checkout page. */
const PROVIDER_PAGE = `<html><head><meta charset="utf-8"></head><body style="font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f6f8fa"><div style="text-align:center"><p style="color:#555">Secure payment</p><h1 style="font-weight:600">Reunion Dinner Ticket × 2</h1><p style="font-size:1.5rem">€130.00</p></div></body></html>`;

/** The newest payment for the event's tickets (the checkout just started). */
function latestPayment(eventId: string) {
	const [payment] = getPaymentsBySubject(`events:event:${eventId}`);
	if (!payment) throw new Error("No payment was created for the checkout");
	return payment;
}

// Elena, Marcus, Sofia, Tariq, and Noah — already-onboarded members "already
// going" to the reunion before Maya even opens the page. Seeded here (not in
// scripts/seed-promo.ts) because the participation_status rows need a real
// event_id, and the event only exists once events-admin-flow.spec.ts has
// created it — this is the actual dependency between the two recordings, not
// just a shared premise. The public "who's going" tile only shows the avatar
// stack once count >= 5, hence 5 names.
const BACKGROUND_ATTENDEE_EMAILS = [
	"elena.ruiz@example.com",
	"marcus.webb@example.com",
	"sofia.novak@example.com",
	"tariq.hassan@example.com",
	"noah.bergman@example.com",
];

// Records: a member opens the reunion dinner (created live by
// events-admin-flow.spec.ts — run that one first), sees who's already going,
// buys 2 tickets, searches for and adds a friend as her second participant,
// answers her food preference and photo consent live (first time through
// checkout), and pays: the hosted checkout is a stand-in page and the payment
// arrives as a signed webhook, as in tests/e2e/tickets.spec.ts.
// Not a CI test — run standalone via `npm run promo-videos` (see
// playwright.promo.config.ts). Re-run after UI changes to the checkout flow
// to refresh the clip.
test("member buys tickets and brings a friend to the reunion", async ({
	browser,
}, testInfo) => {
	const db = openDb();

	const event = db
		.prepare("SELECT id, slug FROM events WHERE title = ? LIMIT 1")
		.get(EVENT_TITLE) as { id: string; slug: string } | undefined;
	if (!event) {
		db.close();
		throw new Error(
			`Event "${EVENT_TITLE}" not found — run events-admin-flow.spec.ts first (it creates this event live).`,
		);
	}

	const product = db
		.prepare("SELECT id FROM products WHERE event_id = ? AND name = ? LIMIT 1")
		.get(event.id, PRODUCT_NAME) as { id: string } | undefined;
	if (!product) {
		db.close();
		throw new Error(
			`Product "${PRODUCT_NAME}" not found on "${EVENT_TITLE}" — run events-admin-flow.spec.ts first (it creates this product live).`,
		);
	}

	// Seed "who's going" now that the event exists. Skips anyone already marked
	// (safe to re-run this spec without re-running the admin one).
	const now = new Date().toISOString();
	for (const email of BACKGROUND_ATTENDEE_EMAILS) {
		const login = db
			.prepare("SELECT id FROM logins WHERE email = ?")
			.get(email) as { id: string } | undefined;
		if (!login) continue;
		const user = db
			.prepare("SELECT id FROM users WHERE login_id = ? LIMIT 1")
			.get(login.id) as { id: string } | undefined;
		if (!user) continue;

		const existing = db
			.prepare(
				"SELECT id FROM participation_status WHERE user_id = ? AND event_id = ?",
			)
			.get(user.id, event.id);
		if (existing) continue;

		db.prepare(
			"INSERT INTO participation_status (id, user_id, event_id, status, updated_at) VALUES (?, ?, ?, 'yes', ?)",
		).run(crypto.randomUUID(), user.id, event.id, now);
	}
	db.close();

	const mayaId = getUserIdByEmail("maya.chen@example.com");
	if (!mayaId) {
		throw new Error(
			"Maya Chen not found — run `npm run db:seed:promo -- --fresh` before recording.",
		);
	}
	const { sessionToken } = createDbSession(mayaId);

	// A manually-created context doesn't inherit the project's `use.video`
	// config the way the built-in `page` fixture does — record explicitly.
	const ctx = await browser.newContext({
		// A manually-created context also doesn't inherit the project's
		// `use.viewport` — leaving it unset defaults to 1280x720, which then
		// mismatches recordVideo.size below and makes Playwright scale/letterbox
		// the capture with grey padding bars.
		viewport: { width: 1100, height: 750 },
		// The venue is in Vienna: times are typed and shown in its time zone.
		timezoneId: "Europe/Vienna",
		recordVideo: {
			dir: testInfo.outputDir,
			size: { width: 1100, height: 750 },
		},
	});
	await ctx.addCookies([
		{
			name: "session",
			value: sessionToken,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
	const page = await ctx.newPage();
	await injectCursor(page);

	try {
		await page.goto(`/events/${event.slug}`);
		await beat(page, 1200);

		// "Who's going" only shows the avatar stack once 5+ people are marked —
		// wait for it to actually render before moving on, proving the seeded
		// background attendees show up live, not just after a reload. The title
		// and CTA button fill the whole first viewport, so the date/location/
		// participants grid is off-screen below the fold until we scroll — do
		// that explicitly, in two stops, so both the location tile and the
		// participants tile actually appear on camera instead of just existing
		// in the DOM.
		await page.waitForSelector("text=4 others", { timeout: 10_000 });
		await smoothScrollIntoView(page, page.locator(".feature-grid"));
		await beat(page, 2200);
		await smoothScrollIntoView(page, page.locator("text=4 others"));
		await beat(page, 2200);

		// The "Buy Your Tickets" CTA lives above the grid we just scrolled past —
		// glide back up to it rather than jump-cutting.
		await smoothScrollIntoView(
			page,
			page.locator(`a[href="/events/${event.slug}/checkout"]`),
		);
		await beat(page, 600);

		await glideClick(
			page,
			page.locator(`a[href="/events/${event.slug}/checkout"]`),
		);
		await page.waitForURL(/\/events\/.+\/checkout/, { timeout: 15_000 });
		await beat(page);

		// Event requirements before ticket selection (spec 4.6) — Maya's food preference and
		// photo consent are pending in the seed, so both steps render live here, one at a time.
		// Each is saved through core's step action; the page then shows the next step.
		await page.waitForSelector("text=Food preferences", { timeout: 10_000 });
		await beat(page, 600);
		await page
			.locator('select[name="foodPreference"]')
			.selectOption("vegetarian");
		await glideClick(page, page.locator('button:has-text("Continue")'));
		await page.waitForSelector("text=Photo consent", { timeout: 8_000 });
		await beat(page, 800);
		await glideClick(page, page.locator('label:has-text("Yes, I consent")'));
		await glideClick(page, page.locator('button:has-text("Continue")'));
		await page.waitForSelector("text=Photo consent", {
			state: "detached",
			timeout: 8_000,
		});
		await beat(page, 1000);

		await glideCheck(
			page,
			page
				.locator(`div:has-text("${PRODUCT_NAME}") input[type="radio"]`)
				.first(),
		);
		await beat(page, 600);
		// Bring a friend — bump quantity from 1 to 2 so a second participant slot
		// opens up on the next step.
		await glideClick(
			page,
			page.getByRole("button", { name: "+", exact: true }),
		);
		await beat(page, 800);

		await glideClick(
			page,
			page.locator('button:has-text("Continue to Participants")'),
		);
		await beat(page, 1000);

		// Slot 1 is auto-locked to Maya (the buyer). Search for the friend she's
		// bringing and add them to slot 2 via the real /api/users/search flow —
		// this is "who I'm going with", not manual name/email entry.
		await glideFill(
			page,
			page.getByPlaceholder("Search participant by name…"),
			"Jordan",
		);
		await page.waitForSelector("text=Jordan Alvarez", { timeout: 8_000 });
		await beat(page, 500);
		await glideClick(page, page.locator("text=Jordan Alvarez").first());
		await beat(page, 800);

		await glideClick(
			page,
			page.locator('button:has-text("Continue to Payment")'),
		);
		await page.waitForSelector('h2:has-text("Order Summary")', {
			timeout: 10_000,
		});
		await beat(page, 1500);

		// Complete Payment sends the buyer to the payment provider's hosted checkout
		// (stripe-mock answers with a checkout.stripe.com address). That page is not
		// ours to record: show a neutral stand-in for a moment.
		await page.route("https://checkout.stripe.com/**", (route) =>
			route.fulfill({
				contentType: "text/html",
				body: PROVIDER_PAGE,
			}),
		);
		await glideClick(page, page.locator('button:has-text("Complete Payment")'));
		await page.waitForURL(/checkout\.stripe\.com/, { timeout: 15_000 });
		await beat(page, 1500);

		// The provider confirms the payment by a signed webhook; the buyer returns to
		// the checkout page, which shows the result once the webhook was handled.
		const payment = latestPayment(event.id);
		const res = await page.request.post(
			new URL("/api/payments/webhook/stripe", testInfo.project.use.baseURL)
				.href,
			signedCheckoutEvent(payment.id),
		);
		if (!res.ok()) throw new Error(`Webhook failed: ${res.status()}`);
		await page.goto(`/events/${event.slug}/checkout?payment=${payment.id}`);
		await page.waitForSelector("text=Payment Successful!", { timeout: 30_000 });
		await beat(page, 2500);
	} finally {
		await closeAndSaveVideo(ctx, page, testInfo);
	}
});
