import { component$, useSignal } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import { Card } from "~/components/ui/Card";
import { Input } from "~/components/ui/Input";
import { Select } from "~/components/ui/Select";
import { TextArea } from "~/components/ui/TextArea";
import { formQuestions } from "~/core/forms/answers";
import { formValidationService } from "~/core/forms/form-validation.service";
import { buildFormPath } from "~/core/forms/forms";
import { FormLockedError, formsService } from "~/core/forms/forms.service";
import { schemaHasMarks } from "~/core/forms/profile-marks";
import { isProfilePurpose, isSurveyForm } from "~/core/forms/purposes";
import { SimpleFormBuilder } from "~/core/forms/SimpleFormBuilder";
import { t } from "~/core/i18n";
import { formPurposes } from "~/core/registry/forms";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import {
	buildFormsAdminBasePath,
	getOwnForm,
	resolveFormsAdminScope,
} from "../../_utils";

export const useForm = routeLoader$(async (event) => {
	const { scope } = await resolveFormsAdminScope(event);
	const form = await getOwnForm(scope, event.params.id);
	if (!form) {
		throw event.redirect(302, buildFormsAdminBasePath(event.params.scope));
	}

	return assertNoPrivateFields({
		form: {
			id: form.id,
			title: form.title,
			slug: form.slug,
			description: form.description,
			purpose: form.purpose,
			visibility: form.visibility,
			schema: form.schema,
		},
		// A form with answers is locked: its questions can no longer change (spec 4.10).
		locked: await formsService.isLocked(form.id),
		questions: formQuestions(form.schema).map((q) => ({
			name: q.name,
			title: q.title,
			type: q.type,
			required: q.required,
		})),
		// A workflow form keeps its purpose: shown, never changed here.
		purposeLabel: form.purpose
			? (formPurposes().find((p) => p.purpose === form.purpose)?.label ??
				form.purpose)
			: null,
		basePath: buildFormsAdminBasePath(event.params.scope),
		publicPath: isSurveyForm(form) ? buildFormPath(form) : null,
		// A locked form may still change its marks (#147): forms that feed profiles, or have marks.
		marksEditable:
			schemaHasMarks(form.schema) || isProfilePurpose(form.purpose),
		// Forms with profile marks (#147) are edited as JSON: the simple builder would drop them.
		hasMarks: schemaHasMarks(form.schema),
		// Marks only feed profiles on forms with a profile purpose; elsewhere they do nothing.
		marksIgnored:
			schemaHasMarks(form.schema) && !isProfilePurpose(form.purpose),
		simpleFields: schemaHasMarks(form.schema)
			? []
			: formValidationService.extractSimpleFieldsFromSurvey(form.schema),
	});
});

export const useUpdateForm = routeAction$(
	async (data, event) => {
		const { scope } = await resolveFormsAdminScope(event);
		const existing = await getOwnForm(scope, event.params.id);
		if (!existing) {
			return { success: false, error: t("admin.forms.notFound") };
		}
		try {
			// A locked form's edit page sends no questions; only its settings change.
			let schema: Record<string, any> | undefined;
			if (data.builderMode === "simple" && data.simpleFieldsJson) {
				// A workflow form may be left empty: its workflow then skips the step.
				const allowEmpty = Boolean(existing.purpose);
				const fields = formValidationService.parseSimpleFields(
					JSON.parse(data.simpleFieldsJson),
					{ allowEmpty },
				);
				schema = formValidationService.buildSurveyJsonFromSimpleFields(
					fields,
					data.title,
					data.description || undefined,
				);
			} else if (
				(data.builderMode === "json" || data.builderMode === "locked") &&
				data.schemaJson
			) {
				// A locked form may still change its profile marks (#147): the service refuses
				// any other change.
				schema = formValidationService.validateSurveyJson(
					JSON.parse(data.schemaJson),
					{ allowEmpty: Boolean(existing.purpose) },
				);
			}

			await formsService.update(existing.id, {
				title: data.title,
				// Workflow forms have no public page: their slug is not asked (#147).
				...(existing.purpose ? {} : { slug: data.slug }),
				description: data.description || null,
				visibility: data.visibility,
				...(schema ? { schema } : {}),
			});
		} catch (error) {
			if (error instanceof FormLockedError)
				return { success: false, error: error.message };
			if (error instanceof SyntaxError || error instanceof z.ZodError)
				return { success: false, error: t("admin.forms.invalidQuestions") };
			if (error instanceof Error && !("status" in error))
				return { success: false, error: error.message };
			throw error;
		}
		throw event.redirect(303, buildFormsAdminBasePath(event.params.scope));
	},
	zod$({
		title: z.string().min(1, t("admin.forms.titleRequired")),
		// Asked only for surveys; workflow forms keep their technical value.
		slug: z
			.string()
			.min(1, t("admin.forms.slugRequired"))
			.regex(/^[a-z0-9_-]+$/, t("admin.forms.slugFormat"))
			.optional(),
		description: z.string().optional(),
		visibility: z.enum(["private", "public"]).default("private"),
		builderMode: z.enum(["simple", "json", "locked"]).default("simple"),
		simpleFieldsJson: z.string().optional(),
		schemaJson: z.string().optional(),
	}),
);

export default component$(() => {
	const loader = useForm();
	const action = useUpdateForm();

	const defaultMode: "simple" | "json" =
		loader.value.simpleFields.length > 0 ? "simple" : "json";
	const builderMode = useSignal(
		((action.formData?.get("builderMode") as string) || defaultMode) as
			| "simple"
			| "json",
	);

	return (
		<div class="max-w-4xl mx-auto px-4 py-8">
			<h1 class="text-3xl font-bold text-gray-900 mb-8">
				{t("admin.forms.edit.editForm")}
			</h1>

			<div class="mb-6">
				<Button
					href={`${loader.value.basePath}/${loader.value.form.id}/responses`}
					variant="secondary"
				>
					{t("admin.forms.edit.viewResponses")}
				</Button>
			</div>

			{(action.value as { error?: string } | undefined)?.error && (
				<div class="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-sm">
					{(action.value as { error?: string }).error}
				</div>
			)}

			{action.value?.failed && action.value?.formErrors?.[0] && (
				<div class="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-sm">
					{action.value.formErrors[0]}
				</div>
			)}

			<Card>
				<Form action={action} class="space-y-6">
					<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
						<Input
							name="title"
							label={t("admin.forms.edit.title")}
							required
							value={action.formData?.get("title") || loader.value.form.title}
							error={action.value?.fieldErrors?.title?.[0]}
						/>
						{!loader.value.form.purpose && (
							<Input
								name="slug"
								label={t("admin.forms.edit.slug")}
								required
								value={action.formData?.get("slug") || loader.value.form.slug}
								error={action.value?.fieldErrors?.slug?.[0]}
								placeholder={t("admin.forms.edit.signupSurvey")}
							/>
						)}
					</div>

					<TextArea
						name="description"
						label={t("admin.forms.edit.description")}
						value={
							(action.formData?.get("description") as string) ||
							loader.value.form.description ||
							""
						}
						rows={3}
					/>

					<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
						<Select
							name="visibility"
							label={t("admin.forms.edit.visibility")}
							value={
								(action.formData?.get("visibility") as string) ||
								loader.value.form.visibility
							}
						>
							<option value="private">
								{t("admin.forms.edit.privateLoginRequired")}
							</option>
							<option value="public">{t("admin.forms.edit.public")}</option>
						</Select>

						{loader.value.purposeLabel && (
							<div data-testid="form-purpose">
								<span class="block text-sm font-medium text-gray-700">
									{t("admin.forms.edit.usedFor")}
								</span>
								<p class="mt-2 text-sm text-gray-900">
									{loader.value.purposeLabel}
								</p>
							</div>
						)}
					</div>

					{loader.value.marksIgnored && (
						<div
							class="p-3 rounded-sm bg-amber-50 border border-amber-300 text-amber-900 text-sm"
							data-testid="form-marks-ignored"
						>
							{t("admin.forms.edit.marksIgnored")}
						</div>
					)}

					{loader.value.locked ? (
						<div data-testid="form-locked">
							<input type="hidden" name="builderMode" value="locked" />
							<div class="p-3 mb-4 rounded-sm bg-amber-50 border border-amber-300 text-amber-900 text-sm">
								{loader.value.purposeLabel
									? t("admin.forms.edit.lockedWorkflow")
									: t("admin.forms.edit.thisFormHasAnswersSo")}
							</div>
							<ol class="list-decimal pl-6 space-y-1 text-sm text-gray-700">
								{loader.value.questions.map((q) => (
									<li key={q.name}>
										{q.title}{" "}
										<span class="text-gray-400">
											({q.type}
											{q.required ? t("admin.forms.edit.required") : ""})
										</span>
									</li>
								))}
							</ol>
							{loader.value.marksEditable && (
								<div class="mt-4">
									<TextArea
										name="schemaJson"
										label={t("admin.forms.edit.marksOnlyJson")}
										value={
											(action.formData?.get("schemaJson") as string) ||
											JSON.stringify(loader.value.form.schema, null, 2)
										}
										rows={14}
									/>
								</div>
							)}
						</div>
					) : (
						<>
							{loader.value.hasMarks ? (
								<input type="hidden" name="builderMode" value="json" />
							) : (
								<Select
									name="builderMode"
									label={t("admin.forms.edit.builderMode")}
									value={builderMode.value}
									onChange$={(event) => {
										builderMode.value = (event.target as HTMLSelectElement)
											.value as "simple" | "json";
									}}
								>
									<option value="simple">
										{t("admin.forms.edit.simpleBuilder")}
									</option>
									<option value="json">
										{t("admin.forms.edit.pasteSurveyjsJson")}
									</option>
								</Select>
							)}
							{builderMode.value === "simple" && !loader.value.hasMarks ? (
								<div class="forms-builder-card">
									<p class="text-sm text-gray-600 mb-2">
										{t("admin.forms.edit.buildFieldsDirectlyIdsAre")}
									</p>
									<SimpleFormBuilder
										inputName="simpleFieldsJson"
										initialValue={
											(action.formData?.get("simpleFieldsJson") as string) ||
											JSON.stringify(loader.value.simpleFields)
										}
									/>
								</div>
							) : (
								<TextArea
									name="schemaJson"
									label={t("admin.forms.edit.surveyjsJson")}
									value={
										(action.formData?.get("schemaJson") as string) ||
										JSON.stringify(loader.value.form.schema, null, 2)
									}
									rows={14}
								/>
							)}
						</>
					)}

					{loader.value.publicPath && (
						<p class="text-sm text-gray-500">
							{t("admin.forms.edit.publicUrl", {
								publicPath: loader.value.publicPath,
							})}
						</p>
					)}

					<div class="flex gap-4">
						<Button type="submit" disabled={action.isRunning}>
							{action.isRunning
								? t("admin.forms.edit.updating")
								: t("admin.forms.edit.updateForm")}
						</Button>
						<Button href={loader.value.basePath} variant="secondary">
							{t("admin.forms.edit.cancel")}
						</Button>
					</div>
				</Form>
			</Card>
		</div>
	);
});
