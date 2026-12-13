import { defineModule, t } from "~/core";
import { jobApprovedNotification } from "./notifications";
import { jobsPages } from "./pages";
import { jobReview } from "./review";
import jobsSchema from "./schema";
import { jobsService } from "./service";

export const jobsModule = defineModule({
	id: "jobs",
	schema: jobsSchema,
	pages: jobsPages,
	// Jobs are managed in the organisation's admin only (not per chapter, 2026-12).
	admin: {
		sections: [
			{
				path: "jobs",
				label: t("jobs.module.jobs"),
				group: "more",
				order: 40,
				scopes: "root",
			},
		],
	},
	menuLinks: [{ key: "jobs", label: t("jobs.module.jobs"), url: "/jobs" }],
	notifications: [jobApprovedNotification],
	// "My things": the listings the user posted.
	userThings: async (user) => (await import("./things")).jobThings(user),
	// Listings are approved in core's Reviews queue (review.ts).
	reviews: { job: jobReview },
	// `jobs:job:<id>` → `<scope path>/jobs/<id>`.
	refs: {
		job: {
			label: t("jobs.module.job"),
			path: "/jobs/:id",
			locate: (ids) => jobsService.locate(ids),
			search: (query, limit) => jobsService.searchPublished(query, limit),
		},
	},
	// Demo jobs and menu links; lazy (dev dependencies stay out of the server).
	seed: async (ctx) => (await import("./seed")).seedJobs(ctx),
});
