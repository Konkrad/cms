/**
 * Online attendance (spec 5.2): personal join links that lead to the meeting from 15 minutes
 * before the start (the meeting address is never on the public page), and organisers added to
 * an event who run it without a role on its scope (Who came tab, manual marking).
 */
import type { Browser } from "@playwright/test";
import {
	createScopeEventInDb,
	createUserSession,
	expect,
	openDb,
	requireModules,
	setParticipationInDb,
	test,
} from "../fixtures";

requireModules("events");

const MEETING = "https://meet.example.com/e2e-room";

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

/** An online event starting in `minutes` (one hour long) with a meeting address. */
function onlineEventStartingIn(
	organizerId: string,
	minutes: number,
	title: string,
) {
	const ev = createScopeEventInDb({ organizerId, title });
	const start = Date.now() + minutes * 60_000;
	const db = openDb();
	db.prepare(
		"UPDATE events SET start_date = ?, end_date = ?, online_url = ? WHERE id = ?",
	).run(
		new Date(start).toISOString(),
		new Date(start + 3600_000).toISOString(),
		MEETING,
		ev.eventId,
	);
	db.close();
	return ev;
}

test("a signed-up member gets a personal link that opens the meeting in time", async ({
	browser,
}) => {
	const organizer = createUserSession("admin");
	const member = createUserSession("user");
	const ev = onlineEventStartingIn(organizer.userId, 5, "E2E online meetup");
	setParticipationInDb(member.userId, ev.eventId, "yes");
	const { ctx, page } = await pageAs(browser, member);
	try {
		const res = await page.goto(`/events/${ev.eventId}`);
		expect(res?.status()).toBe(200);
		// The meeting address is never on the page; the personal link is.
		expect(await page.content()).not.toContain(MEETING);
		const link = page.getByTestId("event-join-link").locator("a");
		const href = await link.getAttribute("href");
		expect(href).toMatch(/^\/events\/join\/[\w-]+$/);

		// Opening it (no login needed: the token is the person) leads to the meeting.
		const join = await ctx.request.get(href as string, { maxRedirects: 0 });
		expect(join.status()).toBe(302);
		expect(join.headers().location).toBe(MEETING);
	} finally {
		await ctx.close();
		ev.cleanup();
		member.cleanup();
		organizer.cleanup();
	}
});

test("the join link says when it opens, before the 15 minutes", async ({
	browser,
}) => {
	const organizer = createUserSession("admin");
	const member = createUserSession("user");
	const ev = onlineEventStartingIn(organizer.userId, 120, "E2E later meetup");
	setParticipationInDb(member.userId, ev.eventId, "yes");
	const { ctx, page } = await pageAs(browser, member);
	try {
		await page.goto(`/events/${ev.eventId}`);
		const href = await page
			.getByTestId("event-join-link")
			.locator("a")
			.getAttribute("href");
		await page.goto(href as string);
		await expect(page.getByTestId("event-join-message")).toContainText(
			"15 minutes before the start",
		);
	} finally {
		await ctx.close();
		ev.cleanup();
		member.cleanup();
		organizer.cleanup();
	}
});

test("an added organiser without a scope role runs the event and marks who came", async ({
	browser,
}) => {
	const creator = createUserSession("admin");
	const helper = createUserSession("user", "e2e-organiser");
	const member = createUserSession("user", "e2e-member", {
		name: "Marked",
		familyName: `Member${Date.now()}`,
	});
	const ev = onlineEventStartingIn(
		creator.userId,
		60 * 24,
		"E2E organised event",
	);
	setParticipationInDb(member.userId, ev.eventId, "yes");
	const db = openDb();
	db.prepare(
		"INSERT INTO event_organizers (event_id, user_id, added_by, created_at) VALUES (?, ?, ?, ?)",
	).run(ev.eventId, helper.userId, creator.userId, new Date().toISOString());
	db.close();
	const { ctx, page } = await pageAs(browser, helper);
	try {
		const res = await page.goto(`/admin/root/events/${ev.eventId}/who-came`);
		expect(res?.status()).toBe(200);
		const row = page
			.getByTestId("who-came")
			.locator("tr", { hasText: "Marked Member" });
		await row.getByRole("button", { name: "Mark as came" }).click();
		await expect(row).toContainText("Marked by an organiser");

		// Only this event: not the scope's other admin pages.
		const list = await page.goto("/admin/root/events");
		expect(list?.status()).toBe(403);
		const organisers = await page.goto(
			`/admin/root/events/${ev.eventId}/organizers`,
		);
		expect(organisers?.status()).toBe(200);
		// Added organisers see the list but do not change it (creator and managers do).
		await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
	} finally {
		await ctx.close();
		const db2 = openDb();
		db2
			.prepare("DELETE FROM event_attendance WHERE event_id = ?")
			.run(ev.eventId);
		db2
			.prepare("DELETE FROM event_organizers WHERE event_id = ?")
			.run(ev.eventId);
		db2.close();
		ev.cleanup();
		member.cleanup();
		helper.cleanup();
		creator.cleanup();
	}
});
