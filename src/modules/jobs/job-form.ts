import type { JobFormData } from "~/contracts/jobs";
import type { Job } from "./schema";

/**
 * The member job form's values, for the page loaders. Kept apart from `job-fields.ts` (the
 * form's validation, which loads the router): page definitions are also loaded by scripts such
 * as the seeds, which would not exit with the router loaded.
 */

/** A listing runs for at most this many days (for members). */
export const MAX_JOB_DAYS = 30;

/** The latest end date a member may give a listing posted now. */
export function latestJobEnd(now = new Date()) {
	const max = new Date(now);
	max.setDate(max.getDate() + MAX_JOB_DAYS);
	return max;
}

/** The member form's starting values: empty for a new listing, else the listing's own. */
export function jobFormData(job?: Job): JobFormData {
	const maxDate = latestJobEnd().toISOString().slice(0, 10);
	return {
		maxDate,
		initial: {
			title: job?.title ?? "",
			editorState: job?.editorState ?? null,
			body: job?.body ?? "",
			locationType: job?.locationType ?? "on-site",
			city: job?.city ?? "",
			country: job?.country ?? "",
			link: job?.link ?? "",
			posterRelation: job?.posterRelation ?? "",
			expiresAt: job ? job.expiresAt.slice(0, 10) : maxDate,
		},
	};
}
