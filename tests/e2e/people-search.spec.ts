/**
 * E2E: finding people. Members (with a membership tier) search `/people` by name and by qualifications marked
 * searchable by members; managers search `/admin/<scope>/members/find` by any qualification
 * (and by sign-up answers, unit-tested in tests/unit/people-search.spec.ts against a form of
 * its own).
 */

import type { Browser } from "@playwright/test";
import {
	createQualificationInDb,
	createQualificationTypeInDb,
	createUserSession,
	createUserSessionWithMembership,
	expect,
	requireModules,
	test,
} from "../fixtures";

async function pageFor(browser: Browser, sessionToken: string) {
	const ctx = await browser.newContext();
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
	return { ctx, page: await ctx.newPage() };
}

requireModules("qualifications");

const tag = Date.now().toString(36);
const OPEN = `E2E Graduate ${tag}`;
const CLOSED = `E2E Student ${tag}`;

let holder: ReturnType<typeof createUserSession>;
const cleanups: Array<() => void> = [];

test.beforeAll(() => {
	holder = createUserSession("user", "people", {
		name: `Holder${tag}`,
		familyName: "Person",
	});
	const open = createQualificationTypeInDb({
		label: OPEN,
		searchableByMembers: true,
	});
	const closed = createQualificationTypeInDb({ label: CLOSED });
	cleanups.push(
		open.cleanup,
		closed.cleanup,
		createQualificationInDb(holder.userId, open.typeId, "approved").cleanup,
		createQualificationInDb(holder.userId, closed.typeId, "approved").cleanup,
	);
});

test.afterAll(() => {
	for (const c of cleanups.reverse()) c();
	holder.cleanup();
});

test("guests are sent to the login", async ({ guestPage: page }) => {
	await page.goto("/people");
	await expect(page).toHaveURL(/\/login/);
});

test("an account without a membership tier cannot search", async ({
	memberPage: page,
}) => {
	const response = await page.goto("/people");
	expect(response?.status()).toBe(403);
	await expect(page.getByTestId("people-members-only")).toBeVisible();
	await expect(page.getByTestId("people-name")).toHaveCount(0);
});

test("a member finds people by name and by a searchable qualification only", async ({
	browser,
}) => {
	const member = createUserSessionWithMembership("associated");
	const { ctx, page } = await pageFor(browser, member.sessionToken);
	await page.goto("/people");
	const filter = page.getByTestId("people-filter-qualifications.type");
	await expect(filter.locator("option", { hasText: OPEN })).toHaveCount(1);
	await expect(filter.locator("option", { hasText: CLOSED })).toHaveCount(0);

	await filter.selectOption({ label: OPEN });
	await page.getByRole("button", { name: /search/i }).click();
	await expect(page.getByTestId("people-results")).toContainText(
		`Holder${tag} Person`,
	);

	await page.goto(`/people?name=holder${tag}`);
	await expect(page.getByTestId("people-results")).toContainText(
		`Holder${tag} Person`,
	);
	await ctx.close();
	member.cleanup();
});

test("a manager finds members by any qualification", async ({
	adminPage: page,
}) => {
	await page.goto("/admin/root/members");
	await page.getByTestId("find-members-link").click();
	await expect(page).toHaveURL(/\/admin\/root\/members\/find/);
	await page
		.getByTestId("find-filter-qualifications.type")
		.selectOption({ label: CLOSED });
	await page.getByRole("button", { name: /find/i }).click();
	await expect(page.getByTestId("find-results")).toContainText(
		`Holder${tag} Person`,
	);
});
