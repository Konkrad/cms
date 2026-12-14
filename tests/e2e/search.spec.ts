/**
 * E2E: the search page (`/search`): word search, the viewer's visibility and the navigation
 * link. Articles written straight to the DB reach the index on the next run of the
 * `search-index` schedule, hence the polling.
 */

import {
	createArticleInDb,
	createUserSession,
	deleteArticleById,
	expect,
	test,
} from "../fixtures";

const WORD = `zeppelin${Date.now().toString(36)}`;

let author: ReturnType<typeof createUserSession>;
const ids: string[] = [];

test.beforeAll(() => {
	author = createUserSession("admin");
	ids.push(
		createArticleInDb({
			title: `E2E Search ${WORD} trip`,
			body: `<p>A day out with the ${WORD} club.</p>`,
			userId: author.userId,
		}),
		createArticleInDb({
			title: `E2E Search ${WORD} members`,
			body: "<p>Only for members.</p>",
			userId: author.userId,
			visibility: "members",
		}),
	);
});

test.afterAll(() => {
	for (const id of ids) deleteArticleById(id);
	author.cleanup();
});

test("a guest finds public articles by a word beginning, not members-only ones", async ({
	guestPage: page,
}) => {
	// The schedule runs once a minute.
	test.setTimeout(120_000);
	const results = page.getByTestId("search-results");
	await expect(async () => {
		await page.goto(`/search?q=${WORD.slice(0, -2)}`);
		await expect(results).toContainText(`E2E Search ${WORD} trip`, {
			timeout: 1000,
		});
	}).toPass({ timeout: 90_000, intervals: [2000] });
	await expect(results).not.toContainText(`E2E Search ${WORD} members`);

	await page.goto("/search?q=nothingmatchesthis");
	await expect(page.getByTestId("search-empty")).toBeVisible();
});

test("the navigation's search box suggests while typing and opens the search page", async ({
	guestPage: page,
}) => {
	test.setTimeout(120_000);
	await page.goto("/");
	const box = page.getByTestId("nav-search-input");
	const suggestions = page.getByTestId("nav-search-suggestions");
	// Articles written to the DB reach the index with the schedule's next run.
	await expect(async () => {
		await box.fill("");
		await box.fill(WORD.slice(0, -1));
		await expect(
			suggestions.getByTestId("nav-search-item").first(),
		).toContainText(`E2E Search ${WORD} trip`, { timeout: 2000 });
	}).toPass({ timeout: 90_000, intervals: [2000] });
	await expect(suggestions.locator("mark").first()).toBeVisible();
	await suggestions.getByTestId("nav-search-all").click();
	await expect(page).toHaveURL(/\/search\?q=/);
	await expect(page.getByTestId("search-articles")).toContainText(
		`E2E Search ${WORD} trip`,
	);
	// Guests find no people: no people chip.
	await expect(
		page.getByTestId("search-chips").locator('[data-chip="people"]'),
	).toHaveCount(0);
});

test("on small screens the navigation links to the search page", async ({
	guestPage: page,
}) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto("/");
	await page.getByTestId("nav-search").click();
	await expect(page).toHaveURL(/\/search$/);
	await expect(page.getByTestId("search-input")).toBeVisible();
});
