/**
 * E2E tests for the Memberships feature:
 *  - Admin can set a user's membership tier
 *  - Admin can upgrade a tier
 *  - hasTier: full member satisfies associated requirement
 */

import {
	createMembershipInDb,
	createUserSession,
	expect,
	openDb,
	openRowMenu,
	test,
} from "../fixtures";

async function loginAs(page: import("@playwright/test").Page, token: string) {
	await page.context().addCookies([
		{
			name: "session",
			value: token,
			domain: "localhost",
			path: "/",
			httpOnly: true,
			secure: false,
			sameSite: "Strict",
		},
	]);
}

test("admin can set a user membership tier to associated", async ({
	guestPage: page,
}) => {
	const admin = createUserSession("admin");
	// A name of its own, so the paged users list finds the row by search.
	const family = `Tier${Date.now()}`;
	const member = createUserSession("user", "e2e", {
		name: "Member",
		familyName: family,
	});
	try {
		await loginAs(page, admin.sessionToken);
		await page.goto(`/admin/root/users?search=${family}`);

		// Find the member's row by their profile link (unique per user ID)
		const row = page.locator("tr", {
			has: page.locator(`a[href="/users/${member.userId}"]`),
		});
		await expect(row).toBeVisible({ timeout: 10_000 });

		await openRowMenu(row);

		// Click "Set: Associated member" in the dropdown
		await row.locator("button:has-text('Set: Associated member')").click();
		await page.waitForLoadState("networkidle");

		const db = openDb();
		const m = db
			.prepare("SELECT tier FROM user_memberships WHERE user_id = ?")
			.get(member.userId) as any;
		db.close();
		expect(m?.tier).toBe("associated");
	} finally {
		const db = openDb();
		db.prepare("DELETE FROM user_memberships WHERE user_id = ?").run(
			member.userId,
		);
		db.close();
		admin.cleanup();
		member.cleanup();
	}
});

test("admin can upgrade a user from associated to full", async ({
	guestPage: page,
}) => {
	const admin = createUserSession("admin");
	// A name of its own, so the paged users list finds the row by search.
	const family = `Tier${Date.now()}`;
	const member = createUserSession("user", "e2e", {
		name: "Member",
		familyName: family,
	});
	const { cleanup: mc } = createMembershipInDb(member.userId, "associated");
	try {
		await loginAs(page, admin.sessionToken);
		await page.goto(`/admin/root/users?search=${family}`);

		const row = page.locator("tr", {
			has: page.locator(`a[href="/users/${member.userId}"]`),
		});
		await expect(row).toBeVisible({ timeout: 10_000 });

		await openRowMenu(row);

		// Click "Set: Full member" in the dropdown
		await row.locator("button:has-text('Set: Full member')").click();
		await page.waitForLoadState("networkidle");

		const db = openDb();
		const m = db
			.prepare("SELECT tier FROM user_memberships WHERE user_id = ?")
			.get(member.userId) as any;
		db.close();
		expect(m?.tier).toBe("full");
	} finally {
		const db = openDb();
		db.prepare("DELETE FROM user_memberships WHERE user_id = ?").run(
			member.userId,
		);
		db.close();
		mc();
		admin.cleanup();
		member.cleanup();
	}
});
