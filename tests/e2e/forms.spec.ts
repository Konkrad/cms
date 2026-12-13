/**
 * Forms (spec 4.10): a form with answers is locked (its questions can no longer be edited) and
 * Duplicate makes an editable copy of a survey; an organiser fills in an event's debrief (the active events.debrief form) on its Review tab.
 */
import type { Browser } from "@playwright/test";
import {
	createFormInDb,
	createFormResultInDb,
	createScopeEventInDb,
	createScopeInDb,
	createUserSession,
	deleteFormsByTitle,
	deleteScopeById,
	expect,
	getFormResultsBySubject,
	getFormsByTitle,
	getOutboxRows,
	grantScopeRole,
	requireModules,
	setEventDebriefRequested,
	test,
} from "../fixtures";

const suffix = Date.now().toString(36);
const LOCKED = `Locked survey ${suffix}`;
const PROPOSAL = `Region proposal ${suffix}`;

let region: ReturnType<typeof createScopeInDb>;
let chapter: ReturnType<typeof createScopeInDb>;
let rep: ReturnType<typeof createUserSession>;
let coordinator: ReturnType<typeof createUserSession>;
const cleanups: Array<() => void> = [];

test.beforeAll(() => {
	region = createScopeInDb({
		parentPath: "/",
		slug: `e2e-fm-${suffix}`,
		name: "Forms Region",
		kind: "region",
	});
	chapter = createScopeInDb({
		parentPath: region.path,
		slug: "town",
		name: "Forms Town",
		kind: "chapter",
	});
	rep = createUserSession("user", "fm-rep", { name: "Ole", familyName: "Org" });
	grantScopeRole(rep.userId, chapter.id, "representative");
	coordinator = createUserSession("user", "fm-coord");
	grantScopeRole(coordinator.userId, region.id, "coordinator");
});

test.afterAll(() => {
	for (const c of cleanups) c();
	deleteFormsByTitle(LOCKED);
	deleteFormsByTitle(`${LOCKED} (copy)`);
	deleteFormsByTitle(PROPOSAL);
	deleteScopeById(region.id);
	rep.cleanup();
	coordinator.cleanup();
});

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

test("a form with answers is locked; Duplicate makes an editable copy", async ({
	adminPage: page,
}) => {
	const { formId } = createFormInDb({ title: LOCKED });
	createFormResultInDb(formId);

	await page.goto(`/admin/root/forms/${formId}/edit`);
	await expect(page.getByTestId("form-locked")).toBeVisible({
		timeout: 15_000,
	});
	await expect(page.locator('select[name="builderMode"]')).toHaveCount(0);

	await page.goto("/admin/root/forms");
	const row = page.locator(`tr[data-form-id="${formId}"]`);
	await expect(row).toContainText("Locked", { timeout: 15_000 });
	await row.getByRole("button", { name: "Duplicate" }).click();
	await expect(page).toHaveURL(/\/admin\/root\/forms\/[^/]+\/edit\/?$/, {
		timeout: 15_000,
	});
	const [copy] = getFormsByTitle(`${LOCKED} (copy)`);
	expect(copy).toBeTruthy();
	expect(page.url()).toContain(copy.id);
	await expect(page.getByTestId("form-locked")).toHaveCount(0);
	await expect(page.locator('select[name="builderMode"]')).toBeVisible();
});

test("the organiser fills in the debrief of an event that ended; the reviewer is told", async ({
	browser,
}) => {
	// Uses the events module.
	requireModules("events");
	const event = createScopeEventInDb({
		organizerId: rep.userId,
		title: `Ended meetup ${suffix}`,
		slug: `ended-${suffix}`,
		scopeId: chapter.id,
		past: true,
	});
	cleanups.push(event.cleanup);
	setEventDebriefRequested(event.eventId);
	const ref = `events:event:${event.eventId}`;

	// An admin who is not an organiser sees that the debrief is due, but no form.
	const admin = createUserSession("admin");
	const adminView = await pageAs(browser, admin);
	try {
		await adminView.page.goto(
			`/admin/${region.segment}.town/events/${event.eventId}/overview`,
		);
		await expect(
			adminView.page.getByTestId("event-debrief-waiting"),
		).toBeVisible({ timeout: 15_000 });
		await expect(adminView.page.getByTestId("event-debrief")).toHaveCount(0);
	} finally {
		await adminView.ctx.close();
		admin.cleanup();
	}

	const { ctx, page } = await pageAs(browser, rep);
	try {
		await page.goto(
			`/admin/${region.segment}.town/events/${event.eventId}/overview`,
		);
		const form = page.getByTestId("event-debrief");
		await expect(form).toBeVisible({ timeout: 15_000 });
		await form.getByLabel("How many people came?").fill("25");
		await form.locator('[data-question="rating"]').getByLabel("4").check();
		await form.getByLabel("What went well?").fill("Great <b>talks</b>");
		await form.getByRole("button", { name: "Submit debrief" }).click();
		await expect(
			page.getByText("Thank you: the debrief was saved."),
		).toBeVisible({ timeout: 15_000 });
		await page.reload();
		const results = page.getByTestId("event-form-results");
		await expect(results).toContainText("Event debrief", { timeout: 15_000 });
		// Free text is shown as text, never as HTML.
		await expect(results).toContainText("Great <b>talks</b>");
		await expect(page.getByTestId("event-debrief")).toHaveCount(0);
	} finally {
		await ctx.close();
	}
	const [result] = getFormResultsBySubject(ref);
	expect(result.answers).toMatchObject({ attendance: 25, rating: 4 });
	await expect
		.poll(
			() =>
				getOutboxRows({
					notificationId: "events.debrief-submitted",
					recipientUserId: coordinator.userId,
				}).length,
		)
		.toBe(1);
});

test("an overdue debrief is flagged to the managers who cannot fill it in: on the event and in To do", async ({
	browser,
}) => {
	requireModules("events");
	const event = createScopeEventInDb({
		organizerId: rep.userId,
		title: `Overdue meetup ${suffix}`,
		slug: `overdue-${suffix}`,
		scopeId: chapter.id,
		past: true,
	});
	cleanups.push(event.cleanup);
	// Asked eight days ago: the reminder has gone out, the debrief is overdue.
	setEventDebriefRequested(event.eventId, 8);

	const admin = createUserSession("user", "fm-region-admin");
	grantScopeRole(admin.userId, region.id, "admin");
	const { ctx, page } = await pageAs(browser, admin);
	try {
		await page.goto(
			`/admin/${region.segment}.town/events/${event.eventId}/overview`,
		);
		await expect(page.getByTestId("event-debrief-overdue")).toContainText(
			"Only they can fill it in",
			{ timeout: 15_000 },
		);
		await expect(page.getByTestId("event-debrief")).toHaveCount(0);
		await expect(
			page.getByTestId("event-steps").locator('[data-step="debrief"]'),
		).toContainText("Overdue");

		// The region's and the chapter's Overview list it under To do.
		for (const base of [
			`/admin/${region.segment}`,
			`/admin/${region.segment}.town`,
		]) {
			await page.goto(base);
			await expect(
				page.getByTestId("overview-todo-events.overdue-debriefs"),
			).toContainText("debrief is overdue", { timeout: 15_000 });
		}
	} finally {
		await ctx.close();
		admin.cleanup();
	}
});
