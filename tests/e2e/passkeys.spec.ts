/**
 * Passkeys (#55): a logged-in person adds a passkey in their settings, then logs in with it
 * from a fresh browser without an email. Chromium's virtual authenticator plays the device.
 */
import type { BrowserContext } from "@playwright/test";
import { createUserSession, expect, test } from "../fixtures";

async function virtualAuthenticator(
	ctx: BrowserContext,
	page: import("@playwright/test").Page,
) {
	const cdp = await ctx.newCDPSession(page);
	await cdp.send("WebAuthn.enable");
	const { authenticatorId } = await cdp.send(
		"WebAuthn.addVirtualAuthenticator",
		{
			options: {
				protocol: "ctap2",
				transport: "internal",
				hasResidentKey: true,
				hasUserVerification: true,
				isUserVerified: true,
			},
		},
	);
	return { cdp, authenticatorId };
}

test.describe("Passkeys", () => {
	test("add a passkey, then log in with it", async ({ browser }) => {
		test.skip(
			browser.browserType().name() !== "chromium",
			"virtual authenticator is Chromium only",
		);
		const session = createUserSession("user", "passkey");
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
		const page = await ctx.newPage();
		try {
			const { cdp, authenticatorId } = await virtualAuthenticator(ctx, page);
			await page.goto("/profile/settings");
			const settings = page.getByTestId("passkey-settings");
			await expect(settings).toBeVisible({ timeout: 15000 });
			await settings.getByLabel("Name (optional)").fill("Test device");
			await settings
				.getByRole("button", { name: "Add a passkey on this device" })
				.click();
			await expect(settings.getByText("Test device")).toBeVisible({
				timeout: 15000,
			});

			// Log out, keep the device (the same page and its authenticator).
			const { credentials } = await cdp.send("WebAuthn.getCredentials", {
				authenticatorId,
			});
			expect(credentials).toHaveLength(1);
			await ctx.clearCookies();

			await page.goto("/login");
			await page
				.getByTestId("passkey-login")
				.getByRole("button", { name: "Log in with a passkey" })
				.click();
			await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
				timeout: 15000,
			});
			const cookies = await ctx.cookies();
			expect(cookies.some((c) => c.name === "session")).toBe(true);
			await page.goto("/profile/settings");
			await expect(page.getByTestId("passkey-settings")).toContainText(
				"Last used",
			);
		} finally {
			await ctx.close();
			session.cleanup();
		}
	});
});
