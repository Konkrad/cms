/**
 * One search over people, articles and notes (#149): members with a tier find other members
 * with a tier by name while typing and on the search page (with type chips and the
 * directory's filters); guests find no people.
 */
import {
	createMembershipInDb,
	createUserSession,
	createUserSessionWithMembership,
	expect,
	test,
} from "../fixtures";
import { answerOnboarding, pageAs } from "../utils/onboarding";

test("members find members by name while typing and on the search page", async ({
	browser,
	guestPage,
}) => {
	const family = `Findable${Date.now().toString(36)}`;
	const listed = createUserSession("user", "e2e-search", {
		name: "Selma",
		familyName: family,
	});
	const tier = createMembershipInDb(listed.userId, "full");
	const member = createUserSessionWithMembership("associated");
	try {
		await test.step("a member with a tier answers the onboarding questions", async () => {
			const { ctx, page } = await pageAs(browser, listed);
			await answerOnboarding(page);
			await ctx.close();
		});

		await test.step("another member gets them as a suggestion", async () => {
			const { ctx, page } = await pageAs(browser, member);
			await page.goto("/");
			await page.getByTestId("nav-search").click();
			await page.getByTestId("nav-search-input").fill(family.slice(0, -2));
			const person = page
				.getByTestId("nav-search-suggestions")
				.getByTestId("nav-search-person");
			await expect(person).toContainText(`Selma ${family}`);
			await expect(person.locator("mark")).toContainText(family.slice(0, -2));
			await person.click();
			await expect(page).toHaveURL(new RegExp(`/users/${listed.userId}`));

			// Opened people are listed as recent.
			await page.getByTestId("nav-search").click();
			await expect(page.getByTestId("nav-search-recent")).toContainText(
				`Selma ${family}`,
			);

			// A facet lists its values; a value lists the members who have it.
			const chips = page.getByTestId("search-overlay-chips");
			await chips.locator('[data-chip="v.programme"]').click();
			const value = page
				.getByTestId("nav-search-value")
				.filter({ hasText: "Computer Science" });
			await expect(value).toBeVisible();
			await value.click();
			await expect(page).toHaveURL(/type=people/);
			await expect(page.getByTestId("search-active-filter")).toContainText(
				"Computer Science",
			);
			await expect(page.getByTestId("search-people")).toBeVisible();

			// The results page: type chips, people as a list.
			await page.goto(`/search?q=${family}`);
			await expect(page.getByTestId("search-people")).toContainText(
				`Selma ${family}`,
			);
			const resultChips = page.getByTestId("search-chips");
			await expect(resultChips.locator('[data-chip="people"]')).toContainText(
				"(1)",
			);
			await resultChips.locator('[data-chip="people"]').click();
			await expect(page).toHaveURL(/type=people/);
			await page.getByTestId("search-filters").locator("summary").click();
			await page
				.getByTestId("directory-filters")
				.locator('select[data-filter="v.programme"]')
				.selectOption("computer_science");
			await page
				.locator('[data-layout="search"] button[type="submit"]')
				.click();
			await expect(page.getByTestId("search-people")).toContainText(
				`Selma ${family}`,
			);
			await expect(page.getByTestId("search-active-filter")).toBeVisible();
			await ctx.close();
		});

		await test.step("a guest finds no people", async () => {
			await guestPage.goto(`/search?q=${family}`);
			await expect(guestPage.getByTestId("search-empty")).toBeVisible();
			await expect(guestPage.locator('[data-chip="people"]')).toHaveCount(0);
		});
	} finally {
		tier.cleanup();
		member.cleanup();
		listed.cleanup();
	}
});
