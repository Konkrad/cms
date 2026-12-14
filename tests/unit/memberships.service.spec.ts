import { afterEach, describe, expect, it } from "vitest";
import { membershipsService } from "~/core/memberships/memberships.service";
import { createTestMembership, createTestUser, openDb } from "./helpers";

const cleanupIds: string[] = [];
const cleanups: (() => void)[] = [];

afterEach(() => {
	const db = openDb();
	for (const id of cleanupIds.splice(0)) {
		db.prepare("DELETE FROM user_memberships WHERE id = ?").run(id);
	}
	db.close();
	for (const fn of cleanups.splice(0)) fn();
});

describe("membershipsService.setTier", () => {
	it("creates a membership if none exists", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);

		const m = await membershipsService.setTier(userId, "associated");
		cleanupIds.push(m.id);

		expect(m.tier).toBe("associated");
		expect(m.userId).toBe(userId);
	});

	it("updates an existing membership (upsert — one row per user)", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);

		const m1 = await membershipsService.setTier(userId, "associated");
		cleanupIds.push(m1.id);
		const m2 = await membershipsService.setTier(userId, "full");

		const db = openDb();
		const rows = db
			.prepare("SELECT * FROM user_memberships WHERE user_id = ?")
			.all(userId);
		db.close();

		expect(rows).toHaveLength(1);
		expect(m2.tier).toBe("full");
	});
});

describe("membershipsService.upgradeIfHigher", () => {
	it("upgrades associated → full when called with full", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		const { membershipId } = createTestMembership(userId, "associated");
		cleanupIds.push(membershipId);

		await membershipsService.upgradeIfHigher(userId, "full");
		const m = await membershipsService.getByUser(userId);

		expect(m?.tier).toBe("full");
	});

	it("does not downgrade full → associated", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		const { membershipId } = createTestMembership(userId, "full");
		cleanupIds.push(membershipId);

		await membershipsService.upgradeIfHigher(userId, "associated");
		const m = await membershipsService.getByUser(userId);

		expect(m?.tier).toBe("full");
	});

	it("creates a membership if user has none", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);

		await membershipsService.upgradeIfHigher(userId, "full");
		const m = await membershipsService.getByUser(userId);
		if (m) cleanupIds.push(m.id);

		expect(m?.tier).toBe("full");
	});
});

describe("membershipsService.hasTier", () => {
	it("returns true for a full member checking associated requirement", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		const { membershipId } = createTestMembership(userId, "full");
		cleanupIds.push(membershipId);

		expect(await membershipsService.hasTier(userId, "associated")).toBe(true);
	});

	it("returns false for an associated member checking full requirement", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		const { membershipId } = createTestMembership(userId, "associated");
		cleanupIds.push(membershipId);

		expect(await membershipsService.hasTier(userId, "full")).toBe(false);
	});

	it("returns false when user has no membership row", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);

		expect(await membershipsService.hasTier(userId, "associated")).toBe(false);
	});
});

describe("membership end date (#134)", () => {
	const yesterday = () => new Date(Date.now() - 86_400_000).toISOString();
	const nextYear = () => new Date(Date.now() + 365 * 86_400_000).toISOString();

	it("an expired membership unlocks no tier", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		cleanupIds.push(
			createTestMembership(userId, "full", yesterday()).membershipId,
		);

		expect(await membershipsService.hasTier(userId, "associated")).toBe(false);
		expect(await membershipsService.hasTier(userId, "full")).toBe(false);
		expect(await membershipsService.getActiveByUser(userId)).toBeUndefined();
		// The stored row stays for the admin list.
		expect((await membershipsService.getByUser(userId))?.tier).toBe("full");
	});

	it("a membership counts until its end date", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		const end = nextYear();
		cleanupIds.push(createTestMembership(userId, "full", end).membershipId);

		expect(await membershipsService.hasTier(userId, "full")).toBe(true);
		expect(
			await membershipsService.hasTier(userId, "full", new Date(end)),
		).toBe(false);
	});

	it("setTier sets, keeps and clears the end date", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		const end = nextYear();

		const m = await membershipsService.setTier(
			userId,
			"associated",
			undefined,
			undefined,
			end,
		);
		cleanupIds.push(m.id);
		expect(m.expiresAt).toBe(end);
		// Left out: the end date stays.
		expect((await membershipsService.setTier(userId, "full")).expiresAt).toBe(
			end,
		);
		expect(
			(
				await membershipsService.setTier(
					userId,
					"full",
					undefined,
					undefined,
					null,
				)
			).expiresAt,
		).toBeNull();
	});

	it("upgradeIfHigher replaces an expired membership with a running one", async () => {
		const { userId, cleanup } = createTestUser();
		cleanups.push(cleanup);
		cleanupIds.push(
			createTestMembership(userId, "full", yesterday()).membershipId,
		);

		await membershipsService.upgradeIfHigher(userId, "associated");
		const m = await membershipsService.getByUser(userId);
		expect(m).toMatchObject({ tier: "associated", expiresAt: null });
		expect(await membershipsService.hasTier(userId, "associated")).toBe(true);
	});
});
