import type { RequestEventLoader } from "@qwik.dev/router";
import { formatDate, forms, reviews, t } from "~/core";
import {
	DEBRIEF_PURPOSE,
	DEBRIEF_REMINDER_MS,
	isChapterEvent,
} from "../debrief";
import { applicationsService } from "../services/applications";
import { attendanceService, organizersService } from "../services/attendance";
import { inventoryGroupsService } from "../services/inventory-groups";
import { photosService } from "../services/photos";
import { requireAdminEvent } from "./event-guards";
import { signupChoiceOf } from "./signup-fields";

export type EventStepState = "done" | "now" | "later";

export type EventStep = {
	id: "prepare" | "approval" | "signup" | "event" | "photos" | "debrief";
	title: string;
	state: EventStepState;
	/** One line: what happened or what is next. */
	detail: string;
	/** Where the step is done (a tab of the event, or a part of the Overview). */
	href?: string;
};

/**
 * Server-only. The event's way from draft to debrief, as one row of steps on its Overview:
 * each step done, due now or later, with one line and a link to where it is done. Steps that
 * do not apply are left out (approval when the event needs none, the debrief for the
 * organisation's own events or without a debrief form). Changes nothing, only shows the flow.
 */
export async function loadAdminEventSteps(event: RequestEventLoader) {
	const { user, event: e, adminBase } = await requireAdminEvent(event);
	const base = `${adminBase}/events/${e.id}`;
	const ref = `events:event:${e.id}`;
	const now = Date.now();
	const started = new Date(e.startDate).getTime() <= now;
	const ended = new Date(e.endDate).getTime() < now;
	const live = e.status === "published";

	const [chapter, review, groups, people, applications, photos] =
		await Promise.all([
			isChapterEvent(e),
			reviews.statusOf(ref),
			inventoryGroupsService.getByEventId(e.id),
			attendanceService.signedUp(e.id),
			applicationsService.countByStatus(e.id),
			photosService.countByEventId(e.id),
		]);
	const [debriefForm, debriefDone, needsApproval, isOrganiser] =
		await Promise.all([
			chapter ? forms.active(DEBRIEF_PURPOSE) : null,
			forms.hasResult(ref, DEBRIEF_PURPOSE),
			// Asked only while it can still matter: a draft that was never submitted.
			e.status === "draft" && !review
				? reviews.isRequired({ userId: user.id }, ref)
				: false,
			// Submitting and the debrief are the organisers' to do; others are told who does it.
			organizersService.isOrganizer(e.id, user.id),
		]);

	const steps: EventStep[] = [];
	const later = (s: boolean): EventStepState => (s ? "later" : "now");

	steps.push({
		id: "prepare",
		title: t("events.admin.steps.prepare"),
		state: e.status === "draft" ? "now" : "done",
		detail:
			e.status === "draft"
				? isOrganiser
					? t("events.admin.steps.prepareNow")
					: t("events.admin.steps.prepareByOrganisers")
				: e.status === "in_review"
					? t("events.admin.steps.prepareDone")
					: t("events.admin.steps.prepareLive"),
		href:
			e.status === "draft" && isOrganiser
				? `${base}/overview#event-proposal`
				: undefined,
	});

	if (review || needsApproval || e.status === "in_review") {
		const rejected = e.status === "draft" && review?.status === "rejected";
		steps.push({
			id: "approval",
			title: t("events.admin.steps.approval"),
			state:
				e.status === "in_review" || rejected
					? "now"
					: e.status === "published"
						? "done"
						: "later",
			detail:
				e.status === "in_review"
					? t("events.admin.steps.approvalWaiting")
					: rejected
						? t("events.admin.steps.approvalRejected")
						: e.status === "published"
							? review?.decidedAt
								? t("events.admin.steps.approvalDone", {
										date: formatDate(review.decidedAt, "date"),
									})
								: t("events.admin.steps.approvalNotNeeded")
							: t("events.admin.steps.approvalLater"),
			href:
				rejected && isOrganiser ? `${base}/overview#event-proposal` : undefined,
		});
	}

	const choice = signupChoiceOf(e.signupType, groups.length > 0);
	const signup: EventStep = {
		id: "signup",
		title: t("events.admin.steps.signup"),
		state: started ? "done" : live ? "now" : "later",
		detail: t("events.admin.steps.signedUp", { count: people.length }),
		href: `${base}/people`,
	};
	if (choice === "external") {
		signup.detail = t("events.admin.steps.signupExternal");
		signup.href = `${base}/signup`;
	} else if (choice === "rsvp") {
		signup.detail = t("events.admin.steps.going", { count: people.length });
	} else if (choice === "application" && applications.in_review > 0) {
		signup.detail = t("events.admin.steps.applicationsToDecide", {
			count: applications.in_review,
		});
		signup.state = "now";
	} else if (choice === "tickets" && groups.length === 0) {
		signup.detail = t("events.admin.steps.noTicketGroup");
		signup.href = `${base}/signup`;
		signup.state = started ? "done" : "now";
	}
	steps.push(signup);

	steps.push({
		id: "event",
		title: t("events.admin.steps.event"),
		state: ended ? "done" : started ? "now" : "later",
		detail: formatDate(e.startDate, "dateTime"),
	});

	steps.push({
		id: "photos",
		title: t("events.admin.steps.photos"),
		state: photos > 0 ? "done" : later(!started),
		detail: started
			? photos > 0
				? t("events.admin.steps.photosCount", { count: photos })
				: t("events.admin.steps.photosUpload")
			: t("events.admin.steps.afterTheEvent"),
		href: `${base}/photos`,
	});

	if (debriefForm) {
		steps.push({
			id: "debrief",
			title: t("events.admin.steps.debrief"),
			state: debriefDone ? "done" : later(!(live && ended)),
			detail: debriefDone
				? t("events.admin.steps.debriefDone")
				: live && ended
					? isOrganiser
						? t("events.admin.steps.debriefNow")
						: e.debriefRequestedAt &&
								new Date(e.debriefRequestedAt).getTime() <
									now - DEBRIEF_REMINDER_MS
							? t("events.admin.steps.debriefOverdue")
							: t("events.admin.steps.debriefByOrganisers")
					: t("events.admin.steps.afterTheEvent"),
			href:
				!debriefDone && live && ended && isOrganiser
					? `${base}/overview#event-debrief`
					: undefined,
		});
	}

	return { steps };
}

export type AdminEventStepsData = Awaited<
	ReturnType<typeof loadAdminEventSteps>
>;
