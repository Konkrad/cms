/**
 * E2E: the search page (`/search`). The e2e server runs without a vector model
 * (SEARCH_EMBEDDING_MODEL is empty in playwright.config.ts), so this covers word search, the
 * viewer's visibility and the navigation link; search by meaning is unit-tested with a fake
 * model (tests/unit/search.spec.ts). Articles written straight to the DB reach the index on
 * the next run of the `search-index` schedule, hence the polling.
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

test("the navigation links to the search page", async ({ guestPage: page }) => {
	await page.goto("/");
	await page.getByTestId("nav-search").click();
	await expect(page).toHaveURL(/\/search$/);
	await expect(page.getByTestId("search-input")).toBeVisible();
});
