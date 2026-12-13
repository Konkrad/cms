import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import { FormAnswerError, forms, notify, ReviewError, reviews } from "~/core";
import { Alert, Button, FormRenderer, formatDate, t } from "~/core/ui";
import { DEBRIEF_PURPOSE, isChapterEvent } from "../debrief";
import { eventsService } from "../services/events";
import { requireEventOrganiser } from "./event-guards";
import type { AdminEventReviewData } from "./review-data";

const answersSchema = z
	.record(z.string(), z.union([z.string(), z.array(z.string())]))
	.optional();

/**
 * Submits a draft event, a chapter event with the proposal form's answers (spec 5.2). Core decides
 * whether a review is needed: if so the event waits in review (the coordinators above are
 * emailed), otherwise it is published at once.
 */
export const useSubmitProposal = routeAction$(
	async (data, requestEvent) => {
		// The organisers submit their event; managers who are not organisers only see it.
		const { user, event } = await requireEventOrganiser(requestEvent);
		if (event.status !== "draft")
			return requestEvent.fail(400, {
				message: t("events.admin.review.onlyADraftEventCan"),
				fieldErrors: {} as Record<string, string>,
			});
		const ref = `events:event:${event.id}`;
		// Only chapter events answer the proposal form.
		const form = (await isChapterEvent(event))
			? await forms.active("events.proposal")
			: null;
		await eventsService.setAnnounceOnApproval(event.id, data.announce === "on");
		let required: boolean;
		try {
			({ required } = await reviews.submit(
				{ userId: user.id },
				ref,
				form ? { formId: form.id, answers: data.answers ?? {} } : {},
			));
		} catch (error) {
			if (error instanceof FormAnswerError)
				return requestEvent.fail(400, {
					message: error.message,
					fieldErrors: error.fieldErrors,
				});
			if (error instanceof ReviewError)
				return requestEvent.fail(400, {
					message: error.message,
					fieldErrors: {} as Record<string, string>,
				});
			throw error;
		}
		await eventsService.setStatus(
			event.id,
			required ? "in_review" : "published",
		);
		return { success: true, inReview: required };
	},
	zod$({ answers: answersSchema, announce: z.string().optional() }),
);

/** Stores the organiser's debrief (the active `events.debrief` form) and tells the reviewer. */
export const useSubmitDebrief = routeAction$(
	async (data, requestEvent) => {
		const { user, event } = await requireEventOrganiser(requestEvent);
		const ref = `events:event:${event.id}`;
		const form = (await isChapterEvent(event))
			? await forms.active(DEBRIEF_PURPOSE)
			: null;
		if (
			!form ||
			event.status !== "published" ||
			new Date(event.endDate).getTime() > Date.now() ||
			(await forms.hasResult(ref, DEBRIEF_PURPOSE))
		)
			return requestEvent.fail(400, {
				message: t("events.admin.review.thereIsNoDebriefTo"),
				fieldErrors: {} as Record<string, string>,
			});
		try {
			await forms.submit({ userId: user.id }, form.id, {
				subjectRef: ref,
				answers: data.answers ?? {},
			});
		} catch (error) {
			if (error instanceof FormAnswerError)
				return requestEvent.fail(400, {
					message: error.message,
					fieldErrors: error.fieldErrors,
				});
			throw error;
		}
		const to = await reviews.reviewersOf(ref, user.id);
		if (to.length)
			await notify("events.debrief-submitted", {
				to,
				data: { eventId: event.id },
			});
		return { success: true };
	},
	zod$({ answers: answersSchema }),
);

type Props = { data: AdminEventReviewData };

/**
 * The top of an event's Overview: only what needs the viewer (submitting a draft, the reviewer's
 * comment on a rejected one, the debrief of a chapter event that ended) and the answers given
 * so far. The status itself is in the page header.
 */
export const AdminEventReview = component$<Props>(({ data }) => {
	const submit = useSubmitProposal();
	const debrief = useSubmitDebrief();
	const debriefFailed = debrief.value?.failed ? debrief.value : null;
	const failed = submit.value?.failed ? submit.value : null;
	return (
		<div class="space-y-6" data-event-status={data.event.status}>
			{submit.value?.success && (
				<output class="block text-sm text-green-700">
					{submit.value.inReview
						? t("events.admin.review.sentForReview")
						: t("events.admin.review.published")}
				</output>
			)}
			{data.event.status === "draft" && !data.isOrganiser && (
				<p
					class="rounded-lg bg-white p-5 text-sm text-gray-600 shadow-sm"
					data-testid="event-proposal-waiting"
				>
					{data.review?.status === "rejected"
						? t("events.admin.review.organisersChangeAndResubmit")
						: t("events.admin.review.organisersSubmit")}
				</p>
			)}
			{data.event.status === "draft" && data.isOrganiser && (
				<section
					class="bg-white rounded-lg shadow-sm p-6"
					id="event-proposal"
					data-testid="event-proposal"
				>
					<h3 class="text-lg font-semibold mb-1">
						{data.proposalForm?.title ??
							t("events.admin.review.submitTheEvent")}
					</h3>
					{data.proposalForm?.description && (
						<p class="text-sm text-gray-500 mb-4">
							{data.proposalForm?.description}
						</p>
					)}
					{data.review?.status === "rejected" && data.review.comment && (
						<Alert variant="error">
							<p class="font-medium">
								{t("events.admin.review.notApprovedTheReviewerWrote")}
							</p>
							<p class="whitespace-pre-wrap" data-testid="review-comment">
								{data.review.comment}
							</p>
						</Alert>
					)}
					{failed?.message && (
						<p class="mb-4 text-sm text-red-700" role="alert">
							{failed.message}
						</p>
					)}
					<Form action={submit} class="space-y-5">
						{data.proposalForm && (
							<FormRenderer
								questions={data.proposalForm?.questions ?? []}
								errors={
									failed?.fieldErrors as Record<string, string> | undefined
								}
							/>
						)}
						<label class="flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								name="announce"
								checked={data.event.announceOnApproval}
							/>
							{t("events.admin.review.postAnAnnouncementNoteWhen")}
						</label>
						<Button type="submit">
							{t("events.admin.review.submitForReview")}
						</Button>
					</Form>
				</section>
			)}

			{data.debriefDue && !data.isOrganiser && data.debriefOverdue && (
				<div data-testid="event-debrief-overdue">
					<Alert variant="warning">
						{t("events.admin.review.debriefOverdue", {
							date: formatDate(data.event.debriefRequestedAt ?? ""),
						})}
					</Alert>
				</div>
			)}
			{data.debriefDue && !data.isOrganiser && !data.debriefOverdue && (
				<p
					class="rounded-lg bg-white p-5 text-sm text-gray-600 shadow-sm"
					data-testid="event-debrief-waiting"
				>
					{t("events.admin.review.waitingForTheDebrief")}
				</p>
			)}
			{data.debriefForm && !debrief.value?.success && (
				<section
					class="bg-white rounded-lg shadow-sm p-6"
					id="event-debrief"
					data-testid="event-debrief"
				>
					<h3 class="text-lg font-semibold mb-1">{data.debriefForm?.title}</h3>
					{data.debriefForm?.description && (
						<p class="text-sm text-gray-500 mb-4">
							{data.debriefForm?.description}
						</p>
					)}
					{debriefFailed?.message && (
						<p class="mb-4 text-sm text-red-700" role="alert">
							{debriefFailed.message}
						</p>
					)}
					<Form action={debrief} class="space-y-5">
						<FormRenderer
							questions={data.debriefForm?.questions ?? []}
							errors={
								debriefFailed?.fieldErrors as Record<string, string> | undefined
							}
						/>
						<Button type="submit">
							{t("events.admin.review.submitDebrief")}
						</Button>
					</Form>
				</section>
			)}
			{debrief.value?.success && (
				<output class="block text-sm text-green-700">
					{t("events.admin.review.thankYouTheDebriefWas")}
				</output>
			)}

			{data.results.length > 0 && (
				<section
					class="bg-white rounded-lg shadow-sm p-6"
					data-testid="event-form-results"
				>
					<h3 class="text-lg font-semibold mb-3">
						{t("events.admin.review.proposalAndDebrief")}
					</h3>
					<div class="space-y-6">
						{data.results.map((r) => (
							<div key={r.id} data-purpose={r.purpose ?? ""}>
								<p class="font-medium">{r.formTitle}</p>
								<p class="text-xs text-gray-500 mb-2">
									{r.authorName ?? t("events.admin.review.unknown")} ·{" "}
									{formatDate(r.createdAt, "dateTime")}
								</p>
								<dl class="grid gap-2 text-sm">
									{r.rows.map((row) => (
										<div key={row.name}>
											<dt class="font-medium text-gray-700">{row.question}</dt>
											<dd class="text-gray-600 whitespace-pre-wrap">
												{row.answer}
											</dd>
										</div>
									))}
								</dl>
							</div>
						))}
					</div>
				</section>
			)}
		</div>
	);
});
