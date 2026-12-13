import { $, component$, useSignal } from "@qwik.dev/core";
import { routeAction$, zod$ } from "@qwik.dev/router";
import { requireModuleAdmin, requireWithinScope } from "~/core";
import {
	Alert,
	BlockNoteEditor,
	Button,
	FormCard,
	Input,
	PageHeader,
	Select,
	t,
} from "~/core/ui";
import { jobFieldColumns, jobFieldsSchema } from "../job-fields";
import { jobsService } from "../service";
import type { AdminJobData } from "./edit-data";

export const useUpdateJob = routeAction$(async (data, event) => {
	const { scope, adminBase } = await requireModuleAdmin(event, {
		module: "jobs",
	});

	const before = await jobsService.getById(event.params.id);
	await requireWithinScope(event, scope, before);
	if (!before)
		return event.fail(404, { message: t("jobs.admin.edit.jobNotFound") });
	// Content only: approval happens in the Reviews queue.
	await jobsService.update(event.params.id, jobFieldColumns(data));

	throw event.redirect(303, `${adminBase}/jobs`);
}, zod$(jobFieldsSchema));

export const AdminJobEdit = component$<{ data: AdminJobData }>(({ data }) => {
	const { job, adminBase } = data;
	const updateAction = useUpdateJob();

	const body = useSignal(job.body ?? "");
	const editorState = useSignal(job.editorState ?? "");
	const locationType = useSignal(job.locationType);

	const handleEditorChange$ = $((html: string, state: string) => {
		body.value = html;
		editorState.value = state;
	});

	return (
		<div>
			<PageHeader title={t("jobs.admin.edit.editJob")} />

			<FormCard>
				<form
					preventdefault:submit
					onSubmit$={() => {
						const form = document.querySelector("form") as HTMLFormElement;
						if (form) updateAction.submit(new FormData(form));
					}}
					class="space-y-6"
				>
					<Input
						name="title"
						label={t("jobs.admin.edit.title")}
						required
						value={job.title}
					/>

					<div>
						<span class="block text-sm font-medium text-gray-700 mb-2">
							{t("jobs.admin.edit.description")}
						</span>
						<div class="border border-gray-300 rounded-lg overflow-hidden">
							<BlockNoteEditor
								editorState={job.editorState ?? null}
								content={job.body}
								onChange$={handleEditorChange$}
								textOnly
							/>
						</div>
					</div>
					<input type="hidden" name="body" value={body.value} />
					<input type="hidden" name="editorState" value={editorState.value} />

					<Select
						name="locationType"
						label={t("jobs.admin.edit.locationType")}
						value={job.locationType}
						onChange$={(e) => {
							locationType.value = (e.target as HTMLSelectElement)
								.value as typeof job.locationType;
						}}
					>
						<option value="on-site">{t("jobs.admin.edit.onSiteHybrid")}</option>
						<option value="remote-eu">{t("jobs.admin.edit.remoteEu")}</option>
						<option value="remote-country">
							{t("jobs.admin.edit.remoteSpecificCountry")}
						</option>
					</Select>

					{locationType.value === "on-site" && (
						<Input
							name="city"
							label={t("jobs.admin.edit.city")}
							value={job.city ?? ""}
						/>
					)}

					{(locationType.value === "on-site" ||
						locationType.value === "remote-country") && (
						<Input
							name="country"
							label={t("jobs.admin.edit.country")}
							value={job.country ?? ""}
						/>
					)}

					<Input
						name="link"
						label={t("jobs.admin.edit.applicationLinkCtaOptional")}
						type="url"
						value={job.link ?? ""}
						placeholder={t("jobs.admin.edit.https")}
					/>

					<Select
						name="posterRelation"
						label={t("jobs.admin.edit.posterSRelationToThe")}
						value={job.posterRelation ?? ""}
					>
						<option value="">{t("jobs.admin.edit.notSpecified")}</option>
						<option value="hiring">
							{t("jobs.admin.edit.hiringForThisRole")}
						</option>
						<option value="founder">{t("jobs.admin.edit.founder")}</option>
						<option value="direct-team">
							{t("jobs.admin.edit.directTeam")}
						</option>
						<option value="works-there">
							{t("jobs.admin.edit.worksThere")}
						</option>
						<option value="other">{t("jobs.admin.edit.other")}</option>
					</Select>

					<Input
						name="expiresAt"
						label={t("jobs.admin.edit.expiresOn")}
						type="date"
						required
						value={job.expiresAt.slice(0, 10)}
					/>

					{updateAction.value?.failed && (
						<Alert variant="error">
							{t("jobs.admin.edit.failedToUpdateJobPlease")}
						</Alert>
					)}

					<div class="flex gap-4">
						<Button type="submit">{t("jobs.admin.edit.saveChanges")}</Button>
						<Button href={`${adminBase}/jobs`} variant="secondary">
							{t("jobs.admin.edit.cancel")}
						</Button>
					</div>
				</form>
			</FormCard>
		</div>
	);
});
