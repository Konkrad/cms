/**
 * The personal home on the own profile: "To do" (worked out from what the person organises and
 * may decide) and "Updates" (in-site copies of their notifications), with one count on the user
 * menu. Unit tests: tests/unit/user-updates.spec.ts.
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

test("an organiser sees their to-dos and updates on the profile, with a count on the menu", async ({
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
		const todos = page.getByTestId("personal-todos");
		await expect(todos).toContainText(
			`Submit your draft: Draft meetup ${suffix}`,
			{
				timeout: 15_000,
			},
		);
		const debrief = todos
			.getByTestId("personal-todo")
			.filter({ hasText: `Fill in the debrief for Ended meetup ${suffix}` });
		await expect(debrief).toHaveAttribute("data-overdue", "true");

		const update = page.getByTestId("personal-update").first();
		await expect(update).toContainText(`How did Ended meetup ${suffix} go?`);
		await expect(update).toHaveAttribute("data-unread", "true");
		// Two to-dos and one unread update.
		await expect(page.getByTestId("profile-menu-waiting")).toHaveText("3");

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
