/**
 * Newsletter (#40): an organisation admin creates an issue, lays it out with blocks, sees the
 * email preview change and saves it. No newsletter platform is configured in e2e, so the
 * page says so and the subscription is not offered in the settings.
 */
import { expect, openDb, test } from "../fixtures";

test.describe("Newsletter admin", () => {
	test("creates an issue, adds blocks and saves it", async ({
		adminPage: page,
	}) => {
		const subject = `E2E newsletter ${Date.now().toString(36)}`;
		let issueId: string | null = null;
		try {
			await page.goto("/admin/root/newsletter");
			await expect(page.getByTestId("page-header")).toContainText("Newsletter");
			await expect(
				page.getByText("No newsletter platform is set up"),
			).toBeVisible();

			await page.getByRole("link", { name: "New newsletter" }).click();
			await page.locator('input[name="subject"]').fill(subject);
			await page.locator('input[name="preheader"]').fill("All the news");
			await page.getByRole("button", { name: "Create and open" }).click();
			await page.waitForURL(/\/admin\/root\/newsletter\/[0-9a-f-]+$/);
			issueId = page.url().split("/").pop() ?? null;

			const preview = page.frameLocator('[data-testid="newsletter-preview"]');
			await expect(preview.getByText("All the news").last()).toBeVisible();

			await page.locator('[data-component-type="NewsletterHeading"]').click();
			await expect(page.getByText("Unsaved changes")).toBeVisible();
			const textField = page.locator('input[type="text"]').last();
			await textField.fill("Hello members");
			await expect(preview.getByText("Hello members")).toBeVisible({
				timeout: 10_000,
			});

			await page.locator('[data-component-type="NewsletterDivider"]').click();
			await expect(
				page.getByTestId("newsletter-blocks").locator("li"),
			).toHaveCount(2);

			await page.getByTestId("newsletter-save").click();
			await expect(page.getByText("Saved", { exact: true })).toBeVisible({
				timeout: 15_000,
			});

			const db = openDb();
			const row = db
				.prepare("SELECT content, status FROM newsletter_issues WHERE id = ?")
				.get(issueId) as { content: string; status: string };
			db.close();
			expect(row.status).toBe("draft");
			expect(
				JSON.parse(row.content).map(
					(b: { componentType: string }) => b.componentType,
				),
			).toEqual(["NewsletterHeading", "NewsletterDivider"]);

			await page.goto("/admin/root/newsletter");
			await expect(
				page.getByTestId("newsletter-issues").getByText(subject),
			).toBeVisible();
		} finally {
			if (issueId) {
				const db = openDb();
				db.prepare("DELETE FROM newsletter_issues WHERE id = ?").run(issueId);
				db.close();
			}
		}
	});

	test("offers no subscription without a platform", async ({
		adminPage: page,
	}) => {
		await page.goto("/profile/settings");
		await expect(
			page.getByTestId("page-header").or(page.locator("h1")).first(),
		).toBeVisible();
		await expect(page.getByTestId("newsletter-settings")).toHaveCount(0);
	});
});
