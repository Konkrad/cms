/**
 * Event statistics by campaign channel (#145): a link with `?utm_source=` remembers the
 * channel, a yes stores it, and the organiser sees it on the event's Overview (statistics).
 */
import { expect, openDb, requireModules, test } from "../fixtures";
import { createEventWithInventory } from "../utils/test-data";

requireModules("events");

test("a yes after a link with a channel code is counted for that channel", async ({
	memberPage: page,
	adminPage,
}) => {
	const ev = await createEventWithInventory(
		{
			title: "Channel Event (per-test)",
			startOffsetDays: 14,
			city: "Berlin",
			products: [{ name: "Free Entry", price: 0, maxQuantity: 100 }],
			salesStartOffset: -1,
			salesEndOffset: 30,
			needsTicket: false,
		},
		true,
	);
	await page.goto(`/events/${ev.slug}?utm_source=Instagram`);
	const cookies = await page.context().cookies();
	expect(cookies.find((c) => c.name === "event_channel")?.value).toBe(
		"instagram",
	);
	// The code is remembered: it still counts after moving on without it.
	await page.goto(`/events/${ev.slug}`);
	await page.click('button:has-text("✓ Going")');
	await expect(
		page
			.locator("text=✓ You're attending!")
			.or(page.locator("text=✓ You're Going!")),
	).toBeVisible({ timeout: 5_000 });

	const channelOfYes = () => {
		const db = openDb();
		const row = db
			.prepare(
				"SELECT channel FROM participation_status WHERE event_id = ? AND status = 'yes'",
			)
			.get(ev.id) as { channel: string | null } | undefined;
		db.close();
		return row?.channel;
	};
	await expect.poll(channelOfYes).toBe("instagram");

	await adminPage.goto(`/admin/root/events/${ev.id}/overview`);
	const section = adminPage.getByTestId("event-stat-channels");
	await expect(section).toBeVisible();
	await section.getByLabel("Link for a channel").fill("News Letter");
	await expect(adminPage.getByTestId("channel-link")).toContainText(
		"?utm_source=news-letter",
	);
});
