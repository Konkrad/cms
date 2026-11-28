import {
	FormAnswerError,
	forms,
	notify,
	type ReviewHandlers,
	reviews,
	t,
} from "~/core";
import type { Event } from "./schema/events";
import { applicationsService } from "./services/applications";
import { organizersService } from "./services/attendance";
import { participationService } from "./services/participation";
import { productsService } from "./services/products";

/**
 * Applications to `application` events (spec 5.2): people answer the scope's application form,
 * the event's organisers (or the scope's managers, in the Reviews queue too) accept or reject
 * each one. It is core's review flow (`events:application:<id>`) with the event's organisers as
 * extra deciders; the events module sends the emails in its own words. Server-only.
 */

export const APPLICATION_PURPOSE = "events.application";

export const applicationRef = (id: string) => `events:application:${id}`;

/** Applications close at the deadline when one is set, else when the event starts. */
export function applicationsCloseAt(
	event: Pick<Event, "applicationDeadline" | "startDate">,
): string {
	return event.applicationDeadline ?? event.startDate;
}

export function applicationsOpen(
	event: Pick<Event, "signupType" | "applicationDeadline" | "startDate">,
	now: Date = new Date(),
): boolean {
	return (
		event.signupType === "application" &&
		now.toISOString() < applicationsCloseAt(event)
	);
}

/** Whether an event sells or hands out tickets (then accepted people get a ticket in the checkout). */
async function hasTickets(eventId: string): Promise<boolean> {
	return (await productsService.getByEventId(eventId)).length > 0;
}

/** The review rules and handlers of `events:application` (manifest `reviews.application`). */
export const applicationReview: ReviewHandlers = {
	required: "always",
	deciders: "scope-managers",
	ownEmails: ["requested", "approved", "rejected"],
	// The event's organisers decide its applications, whatever their roles.
	async itemDeciders(id) {
		const application = await applicationsService.getById(id);
		return application ? organizersService.idsOf(application.eventId) : [];
	},
	async locate(ids) {
		return (await applicationsService.locate(ids)).map((a) => ({
			id: a.id,
			scopeId: a.scopeId,
			title: t("events.applications.reviewTitle", {
				name: `${a.name} ${a.familyName}`.trim(),
				title: a.eventTitle,
			}),
		}));
	},
	async onApproved(_ctx, { id, comment }) {
		const decided = await applicationsService.decide(id, "accepted");
		if (!decided) return;
		// Without tickets the place is the sign-up itself; with tickets the person may now get one.
		if (!(await hasTickets(decided.eventId)))
			await participationService.upsert(decided.userId, decided.eventId, "yes");
		await notify("events.application-decided", {
			to: decided.userId,
			data: { applicationId: id, accepted: true, comment },
		});
	},
	async onRejected(_ctx, { id, comment }) {
		const decided = await applicationsService.decide(id, "rejected");
		if (!decided) return;
		await notify("events.application-decided", {
			to: decided.userId,
			data: { applicationId: id, accepted: false, comment },
		});
	},
};

/** Why an application was refused (shown to the applicant). */
export class ApplicationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ApplicationError";
	}
}

/**
 * The application form the event asks: the one picked for it (while it is still an "Event
 * application" form of its scope or above), else the scope's active one; null asks nothing.
 */
export async function applicationForm(
	event: Pick<Event, "scopeId" | "applicationFormId">,
) {
	const ctx = { scopeId: event.scopeId };
	const picked = event.applicationFormId
		? await forms.chosen(ctx, APPLICATION_PURPOSE, event.applicationFormId)
		: null;
	return picked ?? forms.active(ctx, APPLICATION_PURPOSE);
}

/** The application forms an event of this scope can pick, and the scope's default. */
export function applicationFormChoices(scopeId: string) {
	return forms.choices({ scopeId }, APPLICATION_PURPOSE);
}

/**
 * Applies to the event with the form's answers: one application per person while applications
 * are open; the answers are checked against the form (`FormAnswerError`) and the organisers
 * are told.
 */
export async function applyToEvent(
	userId: string,
	event: Event,
	answers: unknown,
): Promise<void> {
	if (!applicationsOpen(event))
		throw new ApplicationError(t("events.applications.closed"));
	const application = await applicationsService.create(event.id, userId);
	if (!application)
		throw new ApplicationError(t("events.applications.alreadyApplied"));
	const form = await applicationForm(event);
	try {
		await reviews.submit({ userId }, applicationRef(application.id), {
			formId: form?.id ?? null,
			answers: answers ?? {},
		});
	} catch (error) {
		// Nothing was submitted: the person can correct the answers and apply again.
		await applicationsService.remove(application.id);
		throw error;
	}
	const to = (await organizersService.idsOf(event.id)).filter(
		(id) => id !== userId,
	);
	if (to.length)
		await notify("events.application-received", {
			to,
			data: { applicationId: application.id },
		});
}

/**
 * Whether a picked application form may be used by an event of this scope (an "Event
 * application" form of the scope or above); no pick is always fine.
 */
export async function checkApplicationForm(
	scopeId: string,
	formId: string | null,
): Promise<string | null> {
	if (!formId) return null;
	const { forms } = await applicationFormChoices(scopeId);
	return forms.some((f) => f.id === formId)
		? null
		: t("events.admin.signup.unknownForm");
}

export { FormAnswerError };
