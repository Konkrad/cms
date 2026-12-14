/**
 * Profile data from the onboarding form (#147): a person changes their onboarding answers in
 * the profile; the marked answers appear on their profile by visibility. A member with a tier
 * sees values marked for members, never those marked for managers; an account without a tier
 * sees none.
 */
import {
	createUserSession,
	createUserSessionWithMembership,
	expect,
	test,
} from "../fixtures";
import { answerOnboarding, pageAs } from "../utils/onboarding";

test("marked onboarding answers show on profiles by visibility", async ({
	browser,
}) => {
	const person = createUserSession("user", "e2e-values", {
		name: "Valerie",
		familyName: "Values",
	});
	const member = createUserSessionWithMembership("associated");
	const noTier = createUserSession("user");
	const sessions = [person, member, noTier];
	try {
		await test.step("the person changes their answers in the profile", async () => {
			const { ctx, page } = await pageAs(browser, person);
			await answerOnboarding(page);
			// Their own settings show every value, also those only managers see.
			await page.goto("/profile/settings");
			const fields = page.getByTestId("profile-fields");
			await expect(fields).toContainText("Computer Science");
			await expect(fields).toContainText("Social media");
			await ctx.close();
		});

		await test.step("a member with a tier sees values marked for members", async () => {
			const { ctx, page } = await pageAs(browser, member);
			await page.goto(`/users/${person.userId}`);
			const fields = page.getByTestId("profile-fields");
			await expect(fields).toContainText("Faculty of Science");
			await expect(fields).toContainText("Computer Science");
			await expect(fields).toContainText(
				"KTH Royal Institute of Technology, Delft University of Technology",
			);
			// Marked for managers only: never shown to members.
			await expect(fields).not.toContainText("Social media");
			await ctx.close();
		});

		await test.step("an account without a tier sees none", async () => {
			const { ctx, page } = await pageAs(browser, noTier);
			await page.goto(`/users/${person.userId}`);
			await expect(page.getByText("Valerie Values")).toBeVisible();
			await expect(page.getByTestId("profile-fields")).toHaveCount(0);
			await expect(page.getByText("Computer Science")).toHaveCount(0);
			await ctx.close();
		});
	} finally {
		for (const s of sessions) s.cleanup();
	}
});

test("the onboarding form has no public page", async ({ adminPage: page }) => {
	await page.goto("/admin/root/forms");
	const row = page.locator("tr", { hasText: "Onboarding Survey" });
	await expect(row).toBeVisible();
	await expect(row.locator('a[href^="/forms/"]')).toHaveCount(0);
});
