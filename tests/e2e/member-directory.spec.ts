/**
 * The member directory (#148): members with a tier find each other by the profile values
 * marked for members; accounts without a tier get a page saying it is for members; managers
 * also filter by values marked for managers in the admin.
 */
import {
	createMembershipInDb,
	createUserSession,
	createUserSessionWithMembership,
	expect,
	test,
} from "../fixtures";
import { answerOnboarding, pageAs } from "../utils/onboarding";

test("members find each other; managers also by what only they see", async ({
	browser,
	adminPage,
}) => {
	const family = `Directory${Date.now().toString(36)}`;
	const listed = createUserSession("user", "e2e-dir", {
		name: "Dirk",
		familyName: family,
	});
	const tier = createMembershipInDb(listed.userId, "full");
	const member = createUserSessionWithMembership("associated");
	const noTier = createUserSession("user");
	try {
		await test.step("a member with a tier answers the onboarding questions", async () => {
			const { ctx, page } = await pageAs(browser, listed);
			await answerOnboarding(page);
			await ctx.close();
		});

		await test.step("another member finds them by programme", async () => {
			const { ctx, page } = await pageAs(browser, member);
			await page.goto("/members");
			await expect(page.getByTestId("directory-pick")).toBeVisible();
			const filters = page.getByTestId("directory-filters");
			// Values marked for managers are no filter for members.
			await expect(
				filters.locator("option", { hasText: "Social media" }),
			).toHaveCount(0);
			await page.locator("#directory-name").fill(family);
			await filters
				.locator('select[data-filter="v.programme"]')
				.selectOption("computer_science");
			await page.getByTestId("directory-submit").click();
			const results = page.getByTestId("directory-results");
			await expect(results).toContainText(`Dirk ${family}`);
			await results.getByText(`Dirk ${family}`).click();
			await expect(page).toHaveURL(new RegExp(`/users/${listed.userId}`));
			await ctx.close();
		});

		await test.step("an account without a tier is told it is for members", async () => {
			const { ctx, page } = await pageAs(browser, noTier);
			await page.goto(`/members?q=${family}`);
			await expect(page.getByTestId("directory-members-only")).toBeVisible();
			await expect(page.getByText(family)).toHaveCount(0);
			await ctx.close();
		});

		await test.step("a manager finds them by a value marked for managers", async () => {
			await adminPage.goto(`/admin/root/directory?search=${family}`);
			await expect(adminPage.getByTestId("directory-table")).toContainText(
				`Dirk ${family}`,
			);
			const source = adminPage.getByTestId("directory-v.source");
			const href = await source
				.locator("option", { hasText: "Social media" })
				.getAttribute("value");
			await source.selectOption(href ?? "");
			await expect(adminPage).toHaveURL(/v\.source=social_media/);
			await expect(adminPage.getByTestId("directory-table")).toContainText(
				`Dirk ${family}`,
			);
		});
	} finally {
		tier.cleanup();
		for (const s of [listed, member, noTier]) s.cleanup();
	}
});
