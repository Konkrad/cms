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

test("the search overlay suggests while typing and opens the search page", async ({
	guestPage: page,
}) => {
	test.setTimeout(120_000);
	await page.goto("/");
	await page.getByTestId("nav-search").click();
	const overlay = page.getByTestId("search-overlay");
	await expect(overlay).toBeVisible();
	// Guests may pick articles and notes, not people.
	const chips = overlay.getByTestId("search-overlay-chips");
	await expect(chips.locator('[data-chip="articles"]')).toBeVisible();
	await expect(chips.locator('[data-chip="people"]')).toHaveCount(0);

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

	// Escape closes it.
	await page.keyboard.press("Escape");
	await expect(overlay).toBeHidden();
	await page.getByTestId("nav-search").click();
	await page.getByTestId("nav-search-input").fill(WORD.slice(0, -1));
	await page.getByTestId("nav-search-all").click();
	await expect(page).toHaveURL(/\/search\?q=/);
	await expect(page.getByTestId("search-articles")).toContainText(
		`E2E Search ${WORD} trip`,
	);
	await expect(
		page.getByTestId("search-chips").locator('[data-chip="people"]'),
	).toHaveCount(0);
});

test("on small screens the search icon opens the overlay too", async ({
	guestPage: page,
}) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto("/");
	await page.getByTestId("nav-search").click();
	await expect(page.getByTestId("search-overlay")).toBeVisible();
	await page.getByTestId("search-overlay-close").click();
	await expect(page.getByTestId("search-overlay")).toBeHidden();
});
