import { afterEach, describe, expect, it } from "vitest";
import { loadJoinPage } from "~/modules/events/public-join";
import {
	attendanceService,
	joinLinksService,
	organizersService,
} from "~/modules/events/services/attendance";
import { teamService } from "~/modules/events/services/team";
import {
	createTestEvent,
	createTestParticipation,
	createTestUser,
	openDb,
} from "./helpers";

const cleanups: Array<() => void> = [];
afterEach(() => {
	for (const fn of cleanups.splice(0).reverse()) fn();
});

function user() {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	return u.userId;
}

/** An online event starting at `start` (one hour long) with a meeting address. */
function onlineEvent(organizer: string, start: Date, overrides = {}) {
	const ev = createTestEvent(organizer, {
		locationType: "online",
		startDate: start.toISOString(),
		endDate: new Date(start.getTime() + 3600_000).toISOString(),
		...overrides,
	});
	const db = openDb();
	db.prepare(
		"UPDATE events SET online_url = ?, status = 'published' WHERE id = ?",
	).run("https://meet.example.com/room", ev.eventId);
	db.close();
	cleanups.push(ev.cleanup);
	return ev.eventId;
}

/** Minimal loader request: records the redirect instead of following it. */
function joinRequest() {
	let status = 200;
	const event = {
		cacheControl() {},
		status(code: number) {
			status = code;
		},
		redirect(code: number, location: string) {
			return { redirect: { code, location } };
		},
	};
	return { event: event as never, status: () => status };
}

async function open(token: string, now: Date) {
	const req = joinRequest();
	try {
		return {
			page: await loadJoinPage(req.event, token, now),
			status: req.status(),
		};
	} catch (thrown) {
		return { thrown, status: req.status() };
	}
}

describe("personal join link", () => {
	const start = new Date("2030-05-01T18:00:00.000Z");
	const at = (minutesFromStart: number) =>
		new Date(start.getTime() + minutesFromStart * 60_000);

	it("leads to the meeting from 15 minutes before the start until the end, and counts once", async () => {
		const organizer = user();
		const member = user();
		const eventId = onlineEvent(organizer, start);
		createTestParticipation(member, eventId, "yes");
		const token = await joinLinksService.tokenFor(eventId, { userId: member });
		// Same person, same link.
		expect(await joinLinksService.tokenFor(eventId, { userId: member })).toBe(
			token,
		);

		const early = await open(token, at(-16));
		expect(early.page).toMatchObject({ state: "notOpen" });
		expect(await attendanceService.hasAttended(eventId, member)).toBe(false);

		const inTime = await open(token, at(-15));
		expect(inTime.thrown).toEqual({
			redirect: { code: 302, location: "https://meet.example.com/room" },
		});
		expect(await attendanceService.hasAttended(eventId, member)).toBe(true);
		await open(token, at(10)); // opening again changes nothing
		const people = await attendanceService.signedUp(eventId);
		expect(people.filter((p) => p.cameVia === "join")).toHaveLength(1);

		expect((await open(token, at(61))).page).toMatchObject({ state: "ended" });
	});

	it("refuses unknown links, people no longer signed up, and events without a meeting", async () => {
		const organizer = user();
		const member = user();
		const eventId = onlineEvent(organizer, start);
		createTestParticipation(member, eventId, "yes");
		const token = await joinLinksService.tokenFor(eventId, { userId: member });

		const unknown = await open("not-a-token", at(0));
		expect(unknown.page).toEqual({ state: "invalid" });
		expect(unknown.status).toBe(404);

		const db = openDb();
		db.prepare(
			"UPDATE participation_status SET status = 'no' WHERE user_id = ? AND event_id = ?",
		).run(member, eventId);
		db.close();
		expect((await open(token, at(0))).page).toMatchObject({
			state: "notSignedUp",
		});

		const inPerson = onlineEvent(organizer, start, {
			locationType: "in_person",
		});
		createTestParticipation(member, inPerson, "yes");
		const inPersonToken = await joinLinksService.tokenFor(inPerson, {
			userId: member,
		});
		expect((await open(inPersonToken, at(0))).page).toMatchObject({
			state: "noMeeting",
		});
	});

	it("never follows a meeting address that is not a web address", async () => {
		const organizer = user();
		const member = user();
		const eventId = onlineEvent(organizer, start);
		const db = openDb();
		db.prepare("UPDATE events SET online_url = ? WHERE id = ?").run(
			"javascript:alert(1)",
			eventId,
		);
		db.close();
		createTestParticipation(member, eventId, "yes");
		const token = await joinLinksService.tokenFor(eventId, { userId: member });
		expect((await open(token, at(0))).page).toMatchObject({
			state: "noMeeting",
		});
	});
});

describe("marking by hand and organisers", () => {
	it("marks and unmarks a signed-up person", async () => {
		const organizer = user();
		const member = user();
		const eventId = onlineEvent(
			organizer,
			new Date("2030-06-01T18:00:00.000Z"),
		);
		createTestParticipation(member, eventId, "yes");
		await attendanceService.record(
			eventId,
			{ userId: member },
			"manual",
			organizer,
		);
		expect(
			(await attendanceService.signedUp(eventId)).find(
				(p) => p.userId === member,
			)?.cameVia,
		).toBe("manual");
		await attendanceService.unmark(eventId, { userId: member });
		expect(await attendanceService.hasAttended(eventId, member)).toBe(false);
	});

	it("treats the creator and the team's organisers as organisers, nobody else", async () => {
		const creator = user();
		const helper = user();
		const volunteer = user();
		const stranger = user();
		const eventId = onlineEvent(creator, new Date("2030-07-01T18:00:00.000Z"));
		expect(await organizersService.isOrganizer(eventId, creator)).toBe(true);
		expect(await organizersService.isOrganizer(eventId, helper)).toBe(false);
		await teamService.add(eventId, helper, creator, "organiser");
		await teamService.add(eventId, volunteer, creator, "volunteer");
		expect(await organizersService.isOrganizer(eventId, helper)).toBe(true);
		// Helpers are on the team but do not run the event.
		expect(await organizersService.isOrganizer(eventId, volunteer)).toBe(false);
		expect((await organizersService.idsOf(eventId)).sort()).toEqual(
			[creator, helper].sort(),
		);
		expect(await organizersService.isOrganizer(eventId, stranger)).toBe(false);
		expect(
			Object.fromEntries(
				(await teamService.list(eventId)).map((m) => [m.id, m.role]),
			),
		).toEqual({ [helper]: "organiser", [volunteer]: "volunteer" });
		await teamService.remove(eventId, helper);
		expect(await organizersService.isOrganizer(eventId, helper)).toBe(false);
	});
});
