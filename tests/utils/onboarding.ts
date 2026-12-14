/** Helpers for e2e specs that need a person's onboarding answers (#147, #148). */
import { type Browser, expect, type Page } from "@playwright/test";
import type { CreatedSession } from "../fixtures";

/** A new browser context logged in as the session's user. */
export async function pageAs(browser: Browser, session: CreatedSession) {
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

/**
 * Answers the onboarding questions of the test seed from the profile (`/profile/answers`):
 * a graduate in Computer Science (science faculty), master, 2021, exchanges at KTH and TU
 * Delft, heard of us on social media (marked for managers only).
 */
export async function answerOnboarding(page: Page) {
	await page.goto("/profile/settings");
	await page.getByTestId("profile-fields-edit").click();
	await expect(page).toHaveURL(/\/profile\/answers/);
	const step = page.locator('[data-requirement="core.onboarding"]');
	await step.locator('input[name="answers.status"][value="graduate"]').check();
	await step.locator('select[name="answers.faculty"]').selectOption("science");
	await step
		.locator('select[name="answers.programme_science"]')
		.selectOption("computer_science");
	await step
		.locator('input[name="answers.degree_level"][value="master"]')
		.check();
	await step
		.locator('select[name="answers.graduation_year"]')
		.selectOption("2021");
	// The repeating panel: two entries.
	await step
		.locator('select[name="answers.further_studies.0.university"]')
		.selectOption("kth");
	await step.getByTestId("panel-add").click();
	await step
		.locator('select[name="answers.further_studies.1.university"]')
		.selectOption("tu_delft");
	await step
		.locator('input[name="answers.how_did_you_hear"][value="social_media"]')
		.check();
	await step.locator('button[type="submit"]').click();
	await expect(page.getByTestId("profile-answers-saved")).toBeVisible({
		timeout: 15000,
	});
}
