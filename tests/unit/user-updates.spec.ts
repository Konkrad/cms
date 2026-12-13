/**
 * A user's "Updates" (in-site copies of their notifications, src/core/notifications). Test plan:
 *  - notify writes one update per user recipient when the definition has a `site` renderer,
 *    also when the user muted the email; none without one, none for ops targets
 *  - unread count, opening one (own only) and marking all read
 *  - the list leaves out updates whose notification no longer exists
 * e2e (tests/e2e/personal-home.spec.ts): the profile's To do and Updates, the menu count
 */
import { eq, inArray } from "drizzle-orm";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/core/db/connection";
import { defineNotification } from "~/core/notifications/define";
import { enqueueNotification } from "~/core/notifications/notify";
import { notificationPreferencesService } from "~/core/notifications/preferences.service";
import { notificationOutbox, userUpdates } from "~/core/notifications/schema";
import { listUpdates } from "~/core/notifications/updates";
import { userUpdatesService } from "~/core/notifications/user-updates.service";
import { createTestUser } from "./helpers";

const cleanups: Array<() => void> = [];
const outboxIds: string[] = [];
afterEach(async () => {
	if (outboxIds.length > 0)
		await db
			.delete(notificationOutbox)
			.where(inArray(notificationOutbox.id, outboxIds.splice(0)));
	for (const fn of cleanups.splice(0)) fn();
});

function user() {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	return u;
}

const email = (data: { thing: string }) => ({
	subject: data.thing,
	react: createElement("p", null, data.thing),
});

const withSite = defineNotification<{ thing: string }>({
	id: "test.with-site",
	label: "With site",
	channels: ["email"],
	optional: true,
	render: { email },
	site: async (data) => ({ text: data.thing, href: "/somewhere" }),
});

const withoutSite = defineNotification<{ thing: string }>({
	id: "test.without-site",
	label: "Without site",
	channels: ["email"],
	optional: false,
	render: { email },
});

const updatesOf = (userId: string) =>
	db.select().from(userUpdates).where(eq(userUpdates.userId, userId));

describe("notify writes updates", () => {
	it("one per user recipient, also when the email is muted", async () => {
		const a = user();
		const b = user();
		// Straight to the table: the test definition is not in the registry the setter checks.
		await notificationPreferencesService.set(
			b.userId,
			withSite.id,
			"email",
			false,
		);
		outboxIds.push(
			...(await enqueueNotification(withSite, {
				to: [a.userId, b.userId],
				data: { thing: "Hello" },
			})),
		);
		const [ua, ub] = [await updatesOf(a.userId), await updatesOf(b.userId)];
		expect(ua).toHaveLength(1);
		expect(ua[0]).toMatchObject({
			notificationId: "test.with-site",
			data: { thing: "Hello" },
			readAt: null,
		});
		// b muted the email: no outbox row for b, but the update is there.
		expect(ub).toHaveLength(1);
		expect(outboxIds).toHaveLength(1);
	});

	it("none without a site renderer", async () => {
		const a = user();
		outboxIds.push(
			...(await enqueueNotification(withoutSite, {
				to: a.userId,
				data: { thing: "x" },
			})),
		);
		expect(await updatesOf(a.userId)).toHaveLength(0);
	});
});

describe("reading updates", () => {
	it("counts unread, opens only own updates and marks all read", async () => {
		const a = user();
		const other = user();
		outboxIds.push(
			...(await enqueueNotification(withSite, {
				to: a.userId,
				data: { thing: "one" },
			})),
			...(await enqueueNotification(withSite, {
				to: a.userId,
				data: { thing: "two" },
			})),
		);
		expect(await userUpdatesService.unreadCount(a.userId)).toBe(2);
		const [first] = await updatesOf(a.userId);
		expect(await userUpdatesService.getOwn(other.userId, first.id)).toBeNull();
		await userUpdatesService.markRead(other.userId, first.id);
		expect(await userUpdatesService.unreadCount(a.userId)).toBe(2);
		await userUpdatesService.markRead(a.userId, first.id);
		expect(await userUpdatesService.unreadCount(a.userId)).toBe(1);
		await userUpdatesService.markAllRead(a.userId);
		expect(await userUpdatesService.unreadCount(a.userId)).toBe(0);
	});

	it("leaves out updates whose notification is not registered", async () => {
		const a = user();
		// The test definition is not in the registry, as for a notification that was removed.
		outboxIds.push(
			...(await enqueueNotification(withSite, {
				to: a.userId,
				data: { thing: "gone" },
			})),
		);
		expect(await updatesOf(a.userId)).toHaveLength(1);
		expect(await listUpdates(a.userId)).toEqual([]);
	});
});
