import { routeAction$, z, zod$ } from "@qwik.dev/router";
import {
	currentScopeRest,
	getRootScope,
	matchPath,
	requireModuleAuth,
	reviews,
	t,
} from "~/core";
import { jobFieldColumns, jobFieldsSchema, tooLongFromNow } from "./job-fields";
import { jobRef, submitJobForReview } from "./review";
import { jobsService } from "./service";

export const useSubmitJob = routeAction$(async (data, event) => {
	const user = await requireModuleAuth(event, "jobs");

	const fields = jobFieldColumns(data);
	if (tooLongFromNow(fields.expiresAt))
		return { failed: true, error: t("jobs.actions.expiryDateCannotBeMore") };

	// Always the organisation's: listings are submitted, reviewed and managed there only.
	const root = await getRootScope();
	if (!root) throw new Error("The organisation's scope is missing");
	const job = await jobsService.create({
		...fields,
		status: "pending",
		suggestedBy: user.id,
		scopeId: root.id,
	});
	// Pending until approved in the Reviews queue (at once when the poster manages the scope).
	await submitJobForReview(user.id, job.id);

	throw event.redirect(303, "/jobs/mine");
}, zod$(jobFieldsSchema));

export const useDeleteMyJob = routeAction$(
	async (data, event) => {
		const user = await requireModuleAuth(event, "jobs");

		const job = await jobsService.getById(data.jobId);
		if (!job || job.suggestedBy !== user.id || job.status !== "pending") {
			return { failed: true };
		}

		await jobsService.delete(data.jobId);
		return { success: true };
	},
	zod$({ jobId: z.string().uuid() }),
);

export const useUpdateMyJob = routeAction$(async (data, event) => {
	const user = await requireModuleAuth(event, "jobs");

	const jobId = matchPath("/jobs/mine/:id/edit", currentScopeRest(event))?.id;
	const job = jobId ? await jobsService.getById(jobId) : undefined;
	if (!job || job.suggestedBy !== user.id || job.status !== "pending") {
		return { failed: true, error: t("jobs.actions.notAllowed") };
	}

	const fields = jobFieldColumns(data);
	if (tooLongFromNow(fields.expiresAt))
		return { failed: true, error: t("jobs.actions.expiryDateCannotBeMore") };

	await jobsService.update(job.id, fields);
	// A rejected listing goes back to review once its poster has changed it.
	if ((await reviews.statusOf(jobRef(job.id)))?.status === "rejected")
		await submitJobForReview(user.id, job.id);

	throw event.redirect(303, "/jobs/mine");
}, zod$(jobFieldsSchema));
