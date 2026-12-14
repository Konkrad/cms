import { defineModule, t } from "~/core";
import { qualificationsPages } from "./pages";
import { claimReview } from "./review";
import qualificationsSchema from "./schema";
import { qualificationsService } from "./service";

export const qualificationsModule = defineModule({
	id: "qualifications",
	schema: qualificationsSchema,
	pages: qualificationsPages,
	admin: {
		sections: [
			{
				path: "qualifications",
				label: t("qualifications.module.qualifications"),
				group: "setup",
				order: 20,
			},
		],
	},
	// Pending claims are approved in core's Reviews queue (review.ts).
	reviews: { claim: claimReview },
	// Statistics pages: who came / the members, by qualification held (one type per batch
	// gives a cohort breakdown).
	statistics: [
		{
			id: "qualifications.byType",
			title: () => t("qualifications.statistics.title"),
			count: (userIds) => qualificationsService.countHoldersByType(userIds),
		},
	],
	// Member directory (#148): "holds qualification X"; members only by types marked findable.
	directoryFilters: [
		{
			id: "qualifications.type",
			title: () => t("qualifications.directory.filter"),
			options: (level) => qualificationsService.directoryOptions(level),
			match: (values, level) =>
				qualificationsService.directoryHolders(values, level),
		},
	],
	// Demo qualification types and user qualifications; lazy (dev dependencies stay out of the server).
	seed: async (ctx) => (await import("./seed")).seedQualifications(ctx),
});
