import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, z, zod$ } from "@qwik.dev/router";
import { ReviewAccessError, ReviewError, reviews } from "~/core";
import { Button, Card, formatDate, t } from "~/core/ui";
import { applicationRef } from "../applications";
import { applicationsService } from "../services/applications";
import type { AdminApplicationsData } from "./applications-data";
import { requireAdminEvent } from "./event-guards";

/**
 * Accepts, or rejects with an optional comment, one application of this event: the same
 * decision as in the Reviews queue (the event's organisers and the scope's managers, never the
 * applicant).
 */
export const useDecideApplication = routeAction$(
	async (data, event) => {
		const { user, event: target } = await requireAdminEvent(event);
		const application = await applicationsService.getById(data.applicationId);
		if (!application || application.eventId !== target.id)
			return event.fail(404, {
				message: t("events.admin.applications.notFound"),
			});
		const status = await reviews.statusOf(applicationRef(application.id));
		if (!status)
			return event.fail(404, {
				message: t("events.admin.applications.notFound"),
			});
		try {
			await reviews.decide(user, status.reviewId, {
				approve: data.decision === "accept",
				// Core needs a comment on a rejection; an application may be declined without one.
				comment:
					data.comment?.trim() ||
					(data.decision === "reject"
						? t("events.admin.applications.defaultRejection")
						: null),
			});
		} catch (error) {
			if (error instanceof ReviewError || error instanceof ReviewAccessError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({
		applicationId: z.string().min(1).max(100),
		decision: z.enum(["accept", "reject"]),
		comment: z.string().max(2000).optional(),
	}),
);

const STATUS: Record<string, string> = {
	in_review: t("events.admin.applications.status.inReview"),
	accepted: t("events.admin.applications.status.accepted"),
	rejected: t("events.admin.applications.status.rejected"),
};

/** The event's applications with their answers, and Accept / Reject for the deciders. */
export const AdminEventApplications = component$<{
	data: AdminApplicationsData;
}>(({ data }) => {
	const decide = useDecideApplication();
	return (
		<div class="container mx-auto px-4 py-8 max-w-4xl space-y-6">
			<div>
				<h1 class="text-3xl font-bold text-gray-900">
					{t("events.admin.applications.title", { title: data.event.title })}
				</h1>
				<p class="mt-2 text-gray-600">
					{data.event.takesApplications
						? t("events.admin.applications.intro", {
								date: formatDate(data.event.closesAt, "dateTime"),
							})
						: t("events.admin.applications.notApplicationEvent")}
				</p>
			</div>
			<Card>
				<dl class="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
					<div>
						<dt class="text-xs text-gray-500">
							{t("events.admin.applications.status.inReview")}
						</dt>
						<dd class="text-2xl font-bold">{data.counts.in_review}</dd>
					</div>
					<div>
						<dt class="text-xs text-gray-500">
							{t("events.admin.applications.status.accepted")}
						</dt>
						<dd class="text-2xl font-bold">{data.counts.accepted}</dd>
					</div>
					<div>
						<dt class="text-xs text-gray-500">
							{t("events.admin.applications.status.rejected")}
						</dt>
						<dd class="text-2xl font-bold">{data.counts.rejected}</dd>
					</div>
					<div>
						<dt class="text-xs text-gray-500">
							{t("events.admin.applications.placesLeft")}
						</dt>
						<dd class="text-2xl font-bold">
							{data.placesLeft ?? t("events.admin.applications.noLimit")}
						</dd>
					</div>
				</dl>
			</Card>
			{decide.value?.failed && (
				<p class="text-sm text-red-700" role="alert">
					{decide.value.message}
				</p>
			)}
			{data.applications.length === 0 ? (
				<p class="text-gray-500">{t("events.admin.applications.none")}</p>
			) : (
				<ul class="space-y-4" data-testid="event-applications">
					{data.applications.map((a) => (
						<li key={a.id}>
							<Card>
								<div class="flex justify-between items-start gap-4">
									<div>
										<p class="font-semibold text-gray-900">{a.name}</p>
										<p class="text-xs text-gray-500">
											{formatDate(a.createdAt, "dateTime")}
										</p>
									</div>
									<span class="text-xs font-medium px-2 py-1 rounded bg-gray-100 text-gray-700">
										{STATUS[a.status]}
									</span>
								</div>
								{a.answers.length > 0 && (
									<dl class="mt-3 space-y-2 text-sm">
										{a.answers.map((row) => (
											<div key={row.question}>
												<dt class="font-medium text-gray-700">
													{row.question}
												</dt>
												<dd class="text-gray-900 whitespace-pre-line">
													{row.answer}
												</dd>
											</div>
										))}
									</dl>
								)}
								{a.status !== "in_review" && a.comment && (
									<p class="mt-3 text-sm text-gray-600">
										{t("events.admin.applications.comment", {
											comment: a.comment,
										})}
									</p>
								)}
								{a.canDecide && (
									<Form action={decide} class="mt-4 space-y-2">
										<input type="hidden" name="applicationId" value={a.id} />
										<textarea
											name="comment"
											rows={2}
											maxLength={2000}
											placeholder={t(
												"events.admin.applications.commentPlaceholder",
											)}
											class="w-full rounded border border-gray-300 p-2 text-sm"
										/>
										<div class="flex gap-2">
											<Button
												type="submit"
												name="decision"
												value="accept"
												size="sm"
												disabled={decide.isRunning}
											>
												{t("events.admin.applications.accept")}
											</Button>
											<Button
												type="submit"
												name="decision"
												value="reject"
												size="sm"
												variant="secondary"
												disabled={decide.isRunning}
											>
												{t("events.admin.applications.reject")}
											</Button>
										</div>
									</Form>
								)}
							</Card>
						</li>
					))}
				</ul>
			)}
		</div>
	);
});
