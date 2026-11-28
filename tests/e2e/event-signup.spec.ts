/**
 * Events v2 (spec 5.2): external events link to the organiser's sign-up page; application events
 * take applications that the event's organisers accept on the Applications tab, after which the
 * person is in.
 */
import type { Browser } from "@playwright/test";
import {
	createScopeEventInDb,
	createUserSession,
	expect,
	openDb,
	requireModules,
	test,
} from "../fixtures";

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

function setSignup(eventId: string, type: string, externalUrl: string | null) {
	const db = openDb();
	db.prepare(
		"UPDATE events SET signup_type = ?, external_url = ? WHERE id = ?",
	).run(type, externalUrl, eventId);
	db.close();
}

test("an external event links to the organiser's sign-up page", async ({
	guestPage: page,
}) => {
	const organizer = createUserSession("admin");
	const ev = createScopeEventInDb({
		organizerId: organizer.userId,
		title: "E2E external event",
	});
	setSignup(ev.eventId, "external", "https://example.org/register");
	try {
		const res = await page.goto(`/events/${ev.eventId}`);
		expect(res?.status()).toBe(200);
		await expect(
			page.getByRole("link", { name: "Register on the organiser's site" }),
		).toHaveAttribute("href", "https://example.org/register");
		// Nothing is sold here.
		const checkout = await page.goto(`/events/${ev.eventId}/checkout`);
		expect(checkout?.status()).toBe(404);
	} finally {
		ev.cleanup();
		organizer.cleanup();
	}
});

test("an organiser accepts an application on the Applications tab", async ({
	browser,
}) => {
	const organizer = createUserSession("user", "e2e-organiser");
	const applicant = createUserSession("user", "e2e-applicant", {
		name: "Applying",
		familyName: `Person${Date.now()}`,
	});
	const ev = createScopeEventInDb({
		organizerId: organizer.userId,
		title: "E2E application event",
	});
	setSignup(ev.eventId, "application", null);
	const a = await pageAs(browser, applicant);
	const o = await pageAs(browser, organizer);
	try {
		await a.page.goto(`/events/${ev.eventId}`);
		await a.page.getByRole("button", { name: "Apply" }).click();
		await expect(a.page.getByTestId("event-application-state")).toContainText(
			"Thanks for applying",
		);

		// The event's creator decides without a role on its scope.
		const tab = await o.page.goto(
			`/admin/root/events/${ev.eventId}/applications`,
		);
		expect(tab?.status()).toBe(200);
		const card = o.page
			.getByTestId("event-applications")
			.locator("li", { hasText: "Applying Person" });
		await card.getByRole("button", { name: "Accept" }).click();

		// The acceptance is applied by core's handler on the next scheduler tick.
		await expect
			.poll(
				async () => {
					await a.page.goto(`/events/${ev.eventId}`);
					return a.page.getByTestId("event-application-state").innerText();
				},
				{ timeout: 60_000, intervals: [2_000] },
			)
			.toContain("you're in");
	} finally {
		await a.ctx.close();
		await o.ctx.close();
		ev.cleanup();
		applicant.cleanup();
		organizer.cleanup();
	}
});
