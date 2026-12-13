import type { RequestEventLoader } from "@qwik.dev/router";
import { forms, itemUrl, reviews } from "~/core";
import { DEBRIEF_PURPOSE, isChapterEvent } from "../debrief";
import { requireAdminEvent } from "./event-guards";

/**
 * Server-only: import from route loaders only, never from components.
 * The event's review state (spec 5.2): its status, the latest review with the reviewer's
 * comment, the active proposal form while it is a draft, and the proposal and debrief answers
 * stored with it (form results by the event's ref; managers of its scope only).
 */
export async function loadAdminEventReview(event: RequestEventLoader) {
	const {
		user,
		event: target,
		itemManagerOnly,
	} = await requireAdminEvent(event, {
		onMissing: "redirect",
	});
	const ref = `events:event:${target.id}`;
	const ended = new Date(target.endDate).getTime() < Date.now();
	// Proposal and debrief forms are for chapter events only.
	const chapter = await isChapterEvent(target);
	const [review, proposal, results, debriefDone] = await Promise.all([
		reviews.statusOf(ref),
		chapter && target.status === "draft"
			? forms.active("events.proposal")
			: null,
		// The stored answers are for the scope's managers; organisers without a role on the
		// scope submit the proposal and debrief here but do not read them back.
		itemManagerOnly ? [] : forms.resultsFor({ userId: user.id }, ref),
		forms.hasResult(ref, DEBRIEF_PURPOSE),
	]);
	// The debrief can be filled in once the published event has ended (asked by the daily
	// schedule, but nothing stops an organiser from doing it earlier).
	const debrief =
		chapter && target.status === "published" && ended && !debriefDone
			? await forms.active(DEBRIEF_PURPOSE)
			: null;
	return {
		event: {
			id: target.id,
			title: target.title,
			status: target.status,
			visibility: target.visibility,
			announceOnApproval: target.announceOnApproval,
			debriefRequestedAt: target.debriefRequestedAt,
			url: await itemUrl("events:event", target),
		},
		review,
		proposalForm: proposal
			? {
					id: proposal.id,
					title: proposal.title,
					description: proposal.description,
					questions: proposal.questions,
				}
			: null,
		debriefForm: debrief
			? {
					id: debrief.id,
					title: debrief.title,
					description: debrief.description,
					questions: debrief.questions,
				}
			: null,
		results: results.map((r) => ({
			id: r.id,
			formTitle: r.formTitle,
			purpose: r.purpose,
			createdAt: r.createdAt,
			authorName: r.authorName,
			rows: r.rows,
		})),
	};
}

export type AdminEventReviewData = Awaited<
	ReturnType<typeof loadAdminEventReview>
>;
