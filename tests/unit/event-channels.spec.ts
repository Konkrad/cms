/**
 * Event statistics by campaign channel (#145): channel names are normalised, a person counts
 * for the channel of their first step, small channels are merged, and an answer keeps the
 * channel of its first yes or maybe.
 */
import { afterEach, describe, expect, it } from "vitest";
import { normalizeChannel } from "~/modules/events/channel";
import { participationService } from "~/modules/events/services/participation";
import {
	funnelByChannel,
	OTHER_CHANNELS,
} from "~/modules/events/services/statistics";
import { createTestEvent, createTestUser, openDb } from "./helpers";

const cleanups: Array<() => void> = [];
afterEach(() => {
	for (const c of cleanups.splice(0).reverse()) c();
});

describe("normalizeChannel", () => {
	it("lower-cases and keeps a short list of characters", () => {
		expect(normalizeChannel(" Instagram ")).toBe("instagram");
		expect(normalizeChannel("Partner Site!")).toBe("partner-site");
		expect(normalizeChannel("news_letter-2")).toBe("news_letter-2");
		expect(normalizeChannel("<script>")).toBe("script");
		expect(normalizeChannel("x".repeat(50))).toHaveLength(32);
		expect(normalizeChannel("!!!")).toBeNull();
		expect(normalizeChannel(null)).toBeNull();
	});
});

const rsvp = (
	userId: string,
	at: string,
	channel: string | null,
	status = "yes",
) => ({ userId, status, updatedAt: at, interestedAt: at, channel });
const order = (
	userId: string,
	at: string,
	channel: string | null,
	status = "paid",
) => ({ userId, status, createdAt: at, channel });

describe("funnelByChannel", () => {
	it("counts each person for the channel of their first step", () => {
		const rsvps = [
			...Array.from({ length: 5 }, (_, i) =>
				rsvp(`ig${i}`, "2026-12-01T10:00:00Z", "instagram"),
			),
			...Array.from({ length: 5 }, (_, i) =>
				rsvp(`d${i}`, "2026-12-01T10:00:00Z", null),
			),
		];
		const orders = [
			// Came by Instagram first; a later newsletter order doesn't move them.
			order("ig0", "2026-12-03T10:00:00Z", "newsletter"),
			order("ig1", "2026-12-03T10:00:00Z", null, "pending"),
			order("d0", "2026-12-03T10:00:00Z", null),
		];
		expect(funnelByChannel(rsvps, orders)).toEqual([
			{ channel: "instagram", interested: 5, checkout: 2, bought: 1 },
			{ channel: null, interested: 5, checkout: 1, bought: 1 },
		]);
	});

	it("merges channels with fewer than 5 people and hides small rows", () => {
		const rsvps = [
			...Array.from({ length: 6 }, (_, i) =>
				rsvp(`n${i}`, "2026-12-01T10:00:00Z", "newsletter"),
			),
			rsvp("a", "2026-12-01T10:00:00Z", "facebook"),
			rsvp("b", "2026-12-01T10:00:00Z", "whatsapp"),
			rsvp("c", "2026-12-01T10:00:00Z", null),
			rsvp("no", "2026-12-01T10:00:00Z", "tiktok", "no"),
		];
		expect(funnelByChannel(rsvps, [])).toEqual([
			{ channel: "newsletter", interested: 6, checkout: 0, bought: 0 },
			{
				channel: OTHER_CHANNELS,
				interested: null,
				checkout: null,
				bought: null,
				groups: 2,
			},
			{ channel: null, interested: null, checkout: null, bought: null },
		]);
	});

	it("is empty while nobody came by a channel", () => {
		expect(
			funnelByChannel([rsvp("a", "2026-12-01T10:00:00Z", null)], []),
		).toEqual([]);
	});
});

describe("participation channel", () => {
	it("keeps the channel of the first yes or maybe", async () => {
		const owner = createTestUser();
		const person = createTestUser();
		const event = createTestEvent(owner.userId);
		cleanups.push(owner.cleanup, person.cleanup, event.cleanup);
		cleanups.push(() => {
			const d = openDb();
			d.prepare("DELETE FROM participation_status WHERE event_id = ?").run(
				event.eventId,
			);
			d.close();
		});

		await participationService.upsert(person.userId, event.eventId, "no", "x");
		expect(
			(await participationService.getStatus(person.userId, event.eventId))
				?.channel,
		).toBeNull();
		await participationService.upsert(
			person.userId,
			event.eventId,
			"maybe",
			"instagram",
		);
		await participationService.upsert(
			person.userId,
			event.eventId,
			"yes",
			"newsletter",
		);
		expect(
			(await participationService.getStatus(person.userId, event.eventId))
				?.channel,
		).toBe("instagram");
	});
});
