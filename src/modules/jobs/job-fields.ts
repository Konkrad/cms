import { z } from "@qwik.dev/router";
import { t } from "~/core/i18n";
import { latestJobEnd } from "./job-form";

/** The fields of a job listing as the member form and the admin edit form post them. */
export const jobFieldsSchema = {
	title: z.string().min(1, t("jobs.actions.titleIsRequired")),
	body: z.string(),
	editorState: z.string().optional(),
	locationType: z.enum(["on-site", "remote-eu", "remote-country"]),
	city: z.string().optional(),
	country: z.string().optional(),
	link: z.string().optional(),
	// The form's "not said" option posts an empty value.
	posterRelation: z.preprocess(
		(v) => (v === "" ? undefined : v),
		z
			.enum(["hiring", "founder", "direct-team", "works-there", "other"])
			.optional(),
	),
	expiresAt: z.string().min(1, t("jobs.actions.expiryDateIsRequired")),
};

const jobFields = z.object(jobFieldsSchema);
export type JobFieldValues = z.infer<typeof jobFields>;

/** The columns a posted form may set: content only, never status, owner or scope. */
export function jobFieldColumns(data: JobFieldValues) {
	return {
		title: data.title,
		body: data.body,
		editorState: data.editorState || null,
		locationType: data.locationType,
		city: data.city || null,
		country: data.country || null,
		link: data.link || null,
		posterRelation: data.posterRelation ?? null,
		expiresAt: new Date(data.expiresAt),
	};
}

/** True when the listing would run longer than members may post it for. */
export function tooLongFromNow(expiresAt: Date) {
	return expiresAt > latestJobEnd();
}
