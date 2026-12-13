/**
 * The personal home (`/profile`): the person's things as cards, each with what waits for them
 * and its latest update, an Updates column (in-site copies of their notifications) and one count
 * on the user menu. Unit tests: tests/unit/user-updates.spec.ts.
 */
import {
	createScopeEventInDb,
	createScopeInDb,
	createUserSession,
	createUserUpdateInDb,
	deleteScopeById,
	expect,
	grantScopeRole,
	isUserUpdateRead,
	requireModules,
	setEventDebriefRequested,
	test,
} from "../fixtures";

const suffix = Date.now().toString(36);

test("an organiser sees their events as cards with their to-dos and updates, and a count on the menu", async ({
	browser,
}) => {
	requireModules("events");
	const region = createScopeInDb({
		parentPath: "/",
		slug: `e2e-ph-${suffix}`,
		name: "Home Region",
		kind: "region",
	});
	const chapter = createScopeInDb({
		parentPath: region.path,
		slug: "town",
		name: "Home Town",
		kind: "chapter",
	});
	const rep = createUserSession("user", "ph-rep");
	grantScopeRole(rep.userId, chapter.id, "representative");
	const draft = createScopeEventInDb({
		organizerId: rep.userId,
		title: `Draft meetup ${suffix}`,
		slug: `ph-draft-${suffix}`,
		scopeId: chapter.id,
		status: "draft",
	});
	const ended = createScopeEventInDb({
		organizerId: rep.userId,
		title: `Ended meetup ${suffix}`,
		slug: `ph-ended-${suffix}`,
		scopeId: chapter.id,
		past: true,
	});
	// Asked eight days ago and still missing: overdue.
	setEventDebriefRequested(ended.eventId, 8);
	const updateId = createUserUpdateInDb(
		rep.userId,
		"events.debrief-requested",
		{
			eventId: ended.eventId,
			reminder: false,
		},
	);

	const ctx = await browser.newContext();
	await ctx.addCookies([
		{
			name: "session",
			value: rep.sessionToken,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
	const page = await ctx.newPage();
	try {
		await page.goto("/profile");
		const card = (eventId: string) =>
			page.locator(
				`[data-testid="my-thing"][data-ref="events:event:${eventId}"]`,
			);
		// What waits for them sits on the event's card: the draft to submit, the overdue debrief.
		await expect(
			card(draft.eventId).getByTestId("my-thing-action"),
		).toContainText(`Submit your draft: Draft meetup ${suffix}`, {
			timeout: 15_000,
		});
		await expect(card(draft.eventId)).toContainText("You organise it");
		const debrief = card(ended.eventId).getByTestId("my-thing-action");
		await expect(debrief).toContainText(
			`Fill in the debrief for Ended meetup ${suffix}`,
		);
		await expect(debrief).toHaveAttribute("data-overdue", "true");
		// Overdue first.
		await expect(page.getByTestId("my-thing").first()).toHaveAttribute(
			"data-ref",
			`events:event:${ended.eventId}`,
		);
		// The latest update shows on its card and in the Updates column.
		await expect(
			card(ended.eventId).getByTestId("my-thing-update"),
		).toContainText(`How did Ended meetup ${suffix} go?`);
		const update = page.getByTestId("personal-update").first();
		await expect(update).toContainText(`How did Ended meetup ${suffix} go?`);
		await expect(update).toHaveAttribute("data-unread", "true");
		// Two to-dos and one unread update.
		await expect(page.getByTestId("profile-menu-waiting")).toHaveText("3");
		// "Needs action" shows only these two.
		await page.goto("/profile?show=action");
		await expect(page.getByTestId("my-thing")).toHaveCount(2);
		await page.goto("/profile");

		// Opening an update marks it read and leads to where it is about now.
		await update.click();
		await expect(page).toHaveURL(
			new RegExp(
				`/admin/${region.segment}\\.town/events/${ended.eventId}/overview`,
			),
			{ timeout: 15_000 },
		);
		expect(isUserUpdateRead(updateId)).toBe(true);
		await expect(page.getByTestId("profile-menu-waiting")).toHaveText("2");

		// Mark all as read.
		createUserUpdateInDb(rep.userId, "events.debrief-requested", {
			eventId: ended.eventId,
			reminder: true,
		});
		await page.goto("/profile");
		await page.getByTestId("mark-updates-read").click();
		await expect(page.getByTestId("mark-updates-read")).toHaveCount(0, {
			timeout: 15_000,
		});
		await expect(
			page.locator('[data-testid="personal-update"][data-unread="true"]'),
		).toHaveCount(0);
	} finally {
		await ctx.close();
		draft.cleanup();
		ended.cleanup();
		deleteScopeById(region.id);
		rep.cleanup();
	}
});

test("settings hold the profile and the private details; the profile page members see is separate", async ({
	browser,
}) => {
	const user = createUserSession("user", "ph-settings");
	const ctx = await browser.newContext();
	await ctx.addCookies([
		{
			name: "session",
			value: user.sessionToken,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
	const page = await ctx.newPage();
	try {
		await page.goto("/profile/settings");
		await expect(page.getByTestId("settings-profile")).toBeVisible({
			timeout: 15_000,
		});
		await expect(page.getByTestId("settings-private")).toBeVisible();
		// The home has neither: no editing, no private details.
		await page.goto("/profile");
		await expect(page.getByTestId("my-things")).toBeVisible();
		await expect(page.getByTestId("settings-private")).toHaveCount(0);
		await expect(
			page.locator('button[aria-label="Change profile picture"]'),
		).toHaveCount(0);
		await page.getByTestId("profile-page-link").click();
		await expect(page).toHaveURL(new RegExp(`/users/${user.userId}`), {
			timeout: 15_000,
		});
	} finally {
		await ctx.close();
		user.cleanup();
	}
});
