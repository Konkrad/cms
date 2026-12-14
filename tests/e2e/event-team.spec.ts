/**
 * An event's team (People tab): a member added as a volunteer with a free team ticket appears in
 * the Team group, has no admin access to the event, and loses the unused ticket when removed.
 * Someone without an account is invited by email; the link creates the account on accepting.
 */
import type { Browser } from "@playwright/test";
import {
	confirmInDialog,
	createTestEventWithProduct,
	createUserSession,
	expect,
	openDb,
	openRowMenu,
	pickPerson,
	requireModules,
	test,
} from "../fixtures";
import { extractAllLinks, waitForEmailHtml } from "../utils/mailpit-client";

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

function ticketCount(eventId: string, userId: string): number {
	const db = openDb();
	const row = db
		.prepare(
			"SELECT COUNT(*) AS n FROM tickets WHERE event_id = ? AND buyer_id = ?",
		)
		.get(eventId, userId) as { n: number };
	db.close();
	return row.n;
}

test("a volunteer joins the team with a team ticket and no admin access", async ({
	browser,
}) => {
	const family = `Volunteer${Date.now()}`;
	const admin = createUserSession("admin", "e2e-team-admin");
	const member = createUserSession("user", "e2e-team-vol", {
		name: "Vera",
		familyName: family,
	});
	const ev = createTestEventWithProduct({
		ownerId: admin.userId,
		title: "E2E Team Event",
	});
	const asAdmin = await pageAs(browser, admin);
	const asVolunteer = await pageAs(browser, member);
	try {
		const page = asAdmin.page;
		const people = `/admin/root/events/${ev.eventId}/people`;
		await page.goto(people);
		const dialog = await pickPerson(page, "add-to-team", family);
		await dialog.locator('select[name="role"]').selectOption("volunteer");
		await dialog.locator('select[name="productId"]').selectOption(ev.productId);
		await dialog.getByRole("button", { name: "Add" }).click();
		await expect(dialog).toBeHidden();

		const row = page.getByTestId("team").locator("tr", { hasText: family });
		await expect(row.getByTestId("team-role")).toHaveText("Volunteer");
		await expect(row).toContainText("Ticket");
		expect(ticketCount(ev.eventId, member.userId)).toBe(1);

		// A helper runs nothing: the event's admin pages stay closed to them.
		const res = await asVolunteer.page.goto(people);
		expect(res?.status()).toBe(403);

		// Taken off the team, the unused team ticket goes too.
		await openRowMenu(row);
		await row.getByRole("button", { name: "Remove from team" }).click();
		await confirmInDialog(page);
		await expect(row).toHaveCount(0);
		await expect.poll(() => ticketCount(ev.eventId, member.userId)).toBe(0);
	} finally {
		await asAdmin.ctx.close();
		await asVolunteer.ctx.close();
		const db = openDb();
		db.prepare("DELETE FROM event_organizers WHERE event_id = ?").run(
			ev.eventId,
		);
		db.close();
		ev.cleanup();
		member.cleanup();
		admin.cleanup();
	}
});

test("someone without an account accepts an emailed team invitation", async ({
	browser,
}) => {
	const email = `e2e-invite-${Date.now()}@example.com`;
	const admin = createUserSession("admin", "e2e-invite-admin");
	const ev = createTestEventWithProduct({
		ownerId: admin.userId,
		title: "E2E Invite Event",
	});
	const asAdmin = await pageAs(browser, admin);
	// Logged out: the project's stored session is not used.
	const guest = await browser.newContext({
		storageState: { cookies: [], origins: [] },
	});
	try {
		const page = asAdmin.page;
		await page.goto(`/admin/root/events/${ev.eventId}/people`);
		await page.getByTestId("invite-to-team").click();
		const dialog = page.getByRole("dialog");
		await dialog.getByLabel("Email address").fill(email);
		await dialog.locator('select[name="role"]').selectOption("crew");
		await dialog.locator('select[name="productId"]').selectOption(ev.productId);
		await dialog.getByRole("button", { name: "Send invitation" }).click();
		await expect(dialog).toBeHidden();
		await expect(page.getByTestId("team-invites")).toContainText(email);

		const html = await waitForEmailHtml(email, 30000, undefined, "invited");
		const link = extractAllLinks(html).find((l) =>
			l.includes("/events/team-invite/"),
		);
		expect(link).toBeTruthy();
		const invitePage = await guest.newPage();
		await invitePage.goto(new URL(link as string).pathname);
		await expect(invitePage.getByTestId("team-invite-message")).toContainText(
			"crew",
		);
		await invitePage.getByTestId("team-invite-accept").click();
		// A new account first completes its profile.
		await expect(invitePage).toHaveURL(/\/profile\/setup/);

		const db = openDb();
		const row = db
			.prepare(
				`SELECT o.role, o.ticket_id FROM event_organizers o
         JOIN users u ON u.id = o.user_id JOIN logins l ON l.id = u.login_id
         WHERE o.event_id = ? AND l.email = ?`,
			)
			.get(ev.eventId, email) as { role: string; ticket_id: string | null };
		db.close();
		expect(row.role).toBe("crew");
		expect(row.ticket_id).toBeTruthy();

		// The link is used up.
		const check = openDb();
		const open = check
			.prepare(
				"SELECT COUNT(*) AS n FROM event_team_invites WHERE event_id = ?",
			)
			.get(ev.eventId) as { n: number };
		check.close();
		expect(open.n).toBe(0);
	} finally {
		await asAdmin.ctx.close();
		await guest.close();
		const db = openDb();
		const user = db
			.prepare(
				"SELECT u.id, l.id AS login FROM users u JOIN logins l ON l.id = u.login_id WHERE l.email = ?",
			)
			.get(email) as { id: string; login: string } | undefined;
		db.prepare("DELETE FROM event_organizers WHERE event_id = ?").run(
			ev.eventId,
		);
		db.prepare("DELETE FROM event_team_invites WHERE event_id = ?").run(
			ev.eventId,
		);
		if (user) {
			db.prepare("DELETE FROM tickets WHERE buyer_id = ?").run(user.id);
			db.prepare("DELETE FROM transactions WHERE user_id = ?").run(user.id);
			db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
			db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
			db.prepare("DELETE FROM logins WHERE id = ?").run(user.login);
		}
		db.close();
		ev.cleanup();
		admin.cleanup();
	}
});
