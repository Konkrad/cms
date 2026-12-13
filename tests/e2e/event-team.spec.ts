/**
 * An event's team (People tab): a member added as a volunteer with a free team ticket appears in
 * the Team group, has no admin access to the event, and loses the unused ticket when removed.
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
