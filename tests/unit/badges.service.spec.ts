import { afterEach, describe, expect, it, vi } from "vitest";
import { badgesService } from "~/core/badges/badges.service";
import { createTestUser, openDb } from "./helpers";

const cleanupTagSlugs: Array<{ userId: string; slug: string }> = [];
const cleanups: (() => void)[] = [];

afterEach(() => {
	const db = openDb();
	for (const { userId, slug } of cleanupTagSlugs.splice(0)) {
		db.prepare("DELETE FROM user_badges WHERE user_id = ? AND slug = ?").run(
			userId,
			slug,
		);
	}
	db.close();
	for (const fn of cleanups.splice(0)) fn();
	vi.restoreAllMocks();
});

describe("badgesService.grant", () => {
	it("creates a badge row", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		cleanupTagSlugs.push({ userId, slug: "test-grant" });

		const tag = await badgesService.grant(
			userId,
			"test-grant",
			"Test",
			"manual",
		);
		expect(tag.slug).toBe("test-grant");
		expect(tag.userId).toBe(userId);
	});

	it("is idempotent — calling twice returns same row", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		cleanupTagSlugs.push({ userId, slug: "idem-tag" });

		const t1 = await badgesService.grant(userId, "idem-tag", "Label", "manual");
		const t2 = await badgesService.grant(userId, "idem-tag", "Label", "manual");

		expect(t1.id).toBe(t2.id);

		const db = openDb();
		const rows = db
			.prepare("SELECT * FROM user_badges WHERE user_id = ? AND slug = ?")
			.all(userId, "idem-tag");
		db.close();
		expect(rows).toHaveLength(1);
	});
});

describe("badgesService.adminGrant", () => {
	it("sets the source to manual and records grantedBy", async () => {
		const { userId, cleanup } = createTestUser();
		const { userId: adminId, cleanup: ac } = createTestUser();
		cleanups.push(cleanup, ac);
		cleanupTagSlugs.push({ userId, slug: "admin-tag" });

		const tag = await badgesService.adminGrant(
			userId,
			"admin-tag",
			"Admin Badge",
			adminId,
		);
		expect(tag.source).toBe("manual");
		expect(tag.grantedBy).toBe(adminId);
	});
});

describe("badgesService.revoke", () => {
	it("deletes a manual badge", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);

		await badgesService.grant(userId, "revoke-me", "Revoke", "manual");
		await badgesService.revoke(userId, "revoke-me");

		const db = openDb();
		const row = db
			.prepare("SELECT * FROM user_badges WHERE user_id = ? AND slug = ?")
			.get(userId, "revoke-me");
		db.close();
		expect(row).toBeUndefined();
	});

	it("keeps a badge that came from a qualification or a rule", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		cleanupTagSlugs.push({ userId, slug: "from-rule" });

		await badgesService.grant(userId, "from-rule", "Rule", "rule");
		await badgesService.revoke(userId, "from-rule");

		const db = openDb();
		const row = db
			.prepare("SELECT * FROM user_badges WHERE user_id = ? AND slug = ?")
			.get(userId, "from-rule");
		db.close();
		expect(row).toBeDefined();
	});
});
