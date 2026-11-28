import { afterEach, describe, expect, it } from "vitest";
import { resolveHandlerCall } from "~/core/registry/handlers";
import { ReviewAccessError, reviews } from "~/core/reviews/reviews";
import { processHandlerCallsOnce } from "~/core/scheduler/handler-calls";
import { scopesService } from "~/core/scopes/scopes.service";
import { signupColumns } from "~/modules/events/admin/signup-fields";
import {
	ApplicationError,
	applicationForm,
	applicationRef,
	applyToEvent,
	checkApplicationForm,
} from "~/modules/events/applications";
import { applicationsService } from "~/modules/events/services/applications";
import { organizersService } from "~/modules/events/services/attendance";
import { eventsService } from "~/modules/events/services/events";
import { participationService } from "~/modules/events/services/participation";
import { createTestEvent, createTestUser, openDb } from "./helpers";

// Events v2 (spec 5.2): application events go through core's review flow with the event's
// organisers as deciders; external events link out.

const cleanups: Array<() => void> = [];
afterEach(() => {
	for (const fn of cleanups.splice(0).reverse()) fn();
});

function user() {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	return u.userId;
}

function outbox(notificationId: string, userId: string): number {
	const db = openDb();
	const row = db
		.prepare(
			"SELECT COUNT(*) AS n FROM notification_outbox WHERE notification_id = ? AND recipient_user_id = ?",
		)
		.get(notificationId, userId) as { n: number };
	db.close();
	return row.n;
}

const runHandlers = () =>
	processHandlerCallsOnce(resolveHandlerCall, new Date(Date.now() + 60_000));

/** A published application event starting in a week. */
async function applicationEvent(
	creator: string,
	deadline: string | null = null,
) {
	const start = new Date(Date.now() + 7 * 86_400_000);
	const ev = createTestEvent(creator, {
		startDate: start.toISOString(),
		endDate: new Date(start.getTime() + 3600_000).toISOString(),
	});
	cleanups.push(ev.cleanup);
	const db = openDb();
	db.prepare(
		"UPDATE events SET signup_type = 'application', application_deadline = ?, status = 'published' WHERE id = ?",
	).run(deadline, ev.eventId);
	db.close();
	return (await eventsService.getById(ev.eventId)) as NonNullable<
		Awaited<ReturnType<typeof eventsService.getById>>
	>;
}

async function reviewIdOf(applicationId: string): Promise<string> {
	const status = await reviews.statusOf(applicationRef(applicationId));
	if (!status) throw new Error("no review");
	return status.reviewId;
}

describe("event applications", () => {
	it("the event's organisers decide, the applicant is told, and an accepted person is signed up", async () => {
		const creator = user();
		const helper = user();
		const applicant = user();
		const stranger = user();
		const event = await applicationEvent(creator);
		await organizersService.add(event.id, helper, creator);

		await applyToEvent(applicant, event, {});
		const application = await applicationsService.getFor(event.id, applicant);
		expect(application?.status).toBe("in_review");
		// The organisers hear about it in the module's words, not core's review request.
		expect(outbox("events.application-received", creator)).toBe(1);
		expect(outbox("events.application-received", helper)).toBe(1);
		expect(outbox("reviews.requested", creator)).toBe(0);

		const ref = applicationRef(application?.id as string);
		const seen = (await reviews.listFor({ id: helper }, [ref])).get(ref);
		expect(seen?.canDecide).toBe(true);
		expect(
			(await reviews.listFor({ id: stranger }, [ref])).get(ref)?.canDecide,
		).toBe(false);
		// Nobody decides their own application.
		expect(
			(await reviews.listFor({ id: applicant }, [ref])).get(ref)?.canDecide,
		).toBe(false);

		const reviewId = await reviewIdOf(application?.id as string);
		await expect(
			reviews.decide({ id: stranger }, reviewId, { approve: true }),
		).rejects.toBeInstanceOf(ReviewAccessError);
		await reviews.decide({ id: helper }, reviewId, { approve: true });
		await runHandlers();

		expect(
			(await applicationsService.getFor(event.id, applicant))?.status,
		).toBe("accepted");
		// No tickets: being accepted is the place.
		expect(
			(await participationService.getStatus(applicant, event.id))?.status,
		).toBe("yes");
		expect(outbox("events.application-decided", applicant)).toBe(1);
		expect(outbox("reviews.decided", applicant)).toBe(0);

		// Running the handler again changes nothing and sends nothing twice.
		await runHandlers();
		expect(outbox("events.application-decided", applicant)).toBe(1);
	});

	it("rejects with a comment and leaves the person out", async () => {
		const creator = user();
		const applicant = user();
		const event = await applicationEvent(creator);
		await applyToEvent(applicant, event, {});
		const application = await applicationsService.getFor(event.id, applicant);
		await reviews.decide(
			{ id: creator },
			await reviewIdOf(application?.id as string),
			{ approve: false, comment: "Full this time" },
		);
		await runHandlers();
		expect(
			(await applicationsService.getFor(event.id, applicant))?.status,
		).toBe("rejected");
		expect(await participationService.getStatus(applicant, event.id)).toBe(
			undefined,
		);
		expect(outbox("events.application-decided", applicant)).toBe(1);
	});

	it("takes one application per person, and none after the deadline", async () => {
		const creator = user();
		const applicant = user();
		const event = await applicationEvent(creator);
		await applyToEvent(applicant, event, {});
		await expect(applyToEvent(applicant, event, {})).rejects.toBeInstanceOf(
			ApplicationError,
		);

		const closed = await applicationEvent(
			creator,
			new Date(Date.now() - 60_000).toISOString(),
		);
		await expect(applyToEvent(user(), closed, {})).rejects.toBeInstanceOf(
			ApplicationError,
		);
	});

	it("refuses applications to events that take none", async () => {
		const creator = user();
		const ev = createTestEvent(creator, {
			startDate: new Date(Date.now() + 86_400_000).toISOString(),
			endDate: new Date(Date.now() + 90_000_000).toISOString(),
		});
		cleanups.push(ev.cleanup);
		const event = await eventsService.getById(ev.eventId);
		await expect(
			applyToEvent(user(), event as NonNullable<typeof event>, {}),
		).rejects.toBeInstanceOf(ApplicationError);
	});
});

/** An "Event application" form of a scope, with one required question; optionally its default. */
function applicationFormIn(scopeId: string, title: string, asDefault = false) {
	const id = crypto.randomUUID();
	const db = openDb();
	db.prepare(
		"INSERT INTO forms (id, scope_id, title, slug, schema, purpose, visibility, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'events.application', 'private', ?, ?)",
	).run(
		id,
		scopeId,
		title,
		`f-${id.slice(0, 8)}`,
		JSON.stringify({
			pages: [
				{
					name: "p1",
					elements: [
						{ type: "text", name: "why", title: "Why?", isRequired: true },
					],
				},
			],
		}),
		new Date().toISOString(),
		new Date().toISOString(),
	);
	if (asDefault)
		db.prepare(
			"INSERT OR REPLACE INTO form_assignments (purpose, scope_id, form_id, updated_at) VALUES ('events.application', ?, ?, ?)",
		).run(scopeId, id, new Date().toISOString());
	db.close();
	cleanups.push(() => {
		const db2 = openDb();
		db2.prepare("DELETE FROM form_assignments WHERE form_id = ?").run(id);
		db2.prepare("DELETE FROM form_results WHERE form_id = ?").run(id);
		db2
			.prepare(
				"UPDATE events SET application_form_id = NULL WHERE application_form_id = ?",
			)
			.run(id);
		db2.prepare("DELETE FROM forms WHERE id = ?").run(id);
		db2.close();
	});
	return id;
}

describe("the application form of an event", () => {
	it("asks the form picked for the event, else the scope's default", async () => {
		const creator = user();
		const root = await scopesService.ensureRoot();
		const scope = await scopesService.create(
			{
				parentId: root.id,
				kind: "region",
				slug: `af-${Date.now().toString(36)}`,
				name: "Forms region",
			},
			new Set(),
		);
		cleanups.push(() => {
			const db = openDb();
			db.prepare("DELETE FROM scopes WHERE id = ?").run(scope.id);
			db.close();
		});
		const fallback = applicationFormIn(scope.id, "Default form", true);
		const workshop = applicationFormIn(scope.id, "Workshop form");
		const ev = createTestEvent(creator, { scopeId: scope.id });
		cleanups.push(ev.cleanup);

		expect(
			(await applicationForm({ scopeId: scope.id, applicationFormId: null }))
				?.id,
		).toBe(fallback);
		expect(
			(
				await applicationForm({
					scopeId: scope.id,
					applicationFormId: workshop,
				})
			)?.id,
		).toBe(workshop);

		// A form of another scope (not above this one) cannot be picked, and is ignored if stored.
		const sibling = await scopesService.create(
			{
				parentId: root.id,
				kind: "region",
				slug: `as-${Date.now().toString(36)}`,
				name: "Other region",
			},
			new Set(),
		);
		cleanups.push(() => {
			const db = openDb();
			db.prepare("DELETE FROM scopes WHERE id = ?").run(sibling.id);
			db.close();
		});
		const foreign = applicationFormIn(sibling.id, "Other form");
		expect(await checkApplicationForm(scope.id, foreign)).toBeTruthy();
		expect(await checkApplicationForm(scope.id, workshop)).toBeNull();
		expect(await checkApplicationForm(scope.id, null)).toBeNull();
		expect(
			(await applicationForm({ scopeId: scope.id, applicationFormId: foreign }))
				?.id,
		).toBe(fallback);
	});

	it("checks the answers against the event's form", async () => {
		const creator = user();
		const root = await scopesService.ensureRoot();
		const form = applicationFormIn(root.id, "Root workshop form");
		const event = await applicationEvent(creator);
		const db = openDb();
		db.prepare("UPDATE events SET application_form_id = ? WHERE id = ?").run(
			form,
			event.id,
		);
		db.close();
		const withForm = await eventsService.getById(event.id);
		const applicant = user();
		await expect(
			applyToEvent(applicant, withForm as typeof event, {}),
		).rejects.toThrow();
		// Nothing stays behind: the person can correct the answers and apply.
		expect(
			await applicationsService.getFor(event.id, applicant),
		).toBeUndefined();
		await applyToEvent(applicant, withForm as typeof event, {
			why: "To learn",
		});
		expect(
			(await applicationsService.getFor(event.id, applicant))?.status,
		).toBe("in_review");
	});
});

describe("sign-up fields", () => {
	it("an external event needs a web address, never another scheme", () => {
		expect(
			signupColumns({
				signupType: "external",
				externalUrl: "javascript:alert(1)",
			}),
		).toHaveProperty("error");
		expect(signupColumns({ signupType: "external" })).toHaveProperty("error");
		expect(
			signupColumns({
				signupType: "external",
				externalUrl: "https://example.org/register",
			}),
		).toEqual({
			signupType: "external",
			externalUrl: "https://example.org/register",
			applicationDeadline: null,
			applicationFormId: null,
		});
	});

	it("keeps the deadline for application events only", () => {
		expect(
			signupColumns({
				signupType: "standard",
				applicationDeadline: "2030-01-01T10:00",
			}),
		).toMatchObject({ applicationDeadline: null, externalUrl: null });
		expect(
			signupColumns({
				signupType: "application",
				applicationDeadline: "2030-01-01T10:00:00.000Z",
			}),
		).toMatchObject({ applicationDeadline: "2030-01-01T10:00:00.000Z" });
	});
});
