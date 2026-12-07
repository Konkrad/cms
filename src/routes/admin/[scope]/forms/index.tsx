import { component$ } from "@qwik.dev/core";
import {
	Form,
	Link,
	routeAction$,
	routeLoader$,
	z,
	zod$,
} from "@qwik.dev/router";
import { AdminTable } from "~/components/ui/AdminTable";
import { Button } from "~/components/ui/Button";
import { PageHeader } from "~/core/admin/Frame/Frame";
import { formResultsService } from "~/core/forms/form-results.service";
import { buildFormPath } from "~/core/forms/forms";
import {
	FormInputError,
	formsService,
	workflowFormsService,
} from "~/core/forms/forms.service";
import { isSurveyForm } from "~/core/forms/purposes";
import { formatDate, t } from "~/core/i18n";
import { formPurposes } from "~/core/registry/forms";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import {
	buildFormsAdminBasePath,
	getOwnForm,
	resolveFormsAdminScope,
} from "./_utils";

export const useFormsData = routeLoader$(async (event) => {
	const { scope, userId } = await resolveFormsAdminScope(event);
	const isRoot = scope.parentId === null;
	// Every workflow has its one form on the organisation from the start, empty until filled.
	if (isRoot) await workflowFormsService.ensureAll(formPurposes(), userId);
	const forms = await formsService.listOwn(scope.id);
	const responseCounts = await formResultsService.getCountsByFormIds(
		forms.map((form) => form.id),
	);

	return assertNoPrivateFields({
		forms: forms.map((form) => ({
			id: form.id,
			title: form.title,
			slug: form.slug,
			purpose: form.purpose,
			visibility: form.visibility,
			updatedAt: form.updatedAt,
			responses: responseCounts[form.id] ?? 0,
			// An empty workflow form is skipped by its workflow.
			empty: formsService.questions(form).length === 0,
			// Workflow forms are filled in their workflow, not on a public survey page.
			publicPath: isSurveyForm(form) ? buildFormPath(form) : null,
		})),
		basePath: buildFormsAdminBasePath(event.params.scope),
	});
});

/** An editable copy of a survey of this scope (how a locked survey's questions are changed). */
export const useDuplicateForm = routeAction$(
	async (data, event) => {
		const { scope, userId } = await resolveFormsAdminScope(event);
		const form = await getOwnForm(scope, data.formId);
		if (!form) return event.fail(404, { message: t("admin.forms.notFound") });
		let copy: Awaited<ReturnType<typeof formsService.duplicate>>;
		try {
			copy = await formsService.duplicate(form.id, userId);
		} catch (error) {
			// Workflow forms are never copied.
			if (error instanceof FormInputError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		throw event.redirect(
			303,
			`${buildFormsAdminBasePath(event.params.scope)}/${copy.id}/edit`,
		);
	},
	zod$({ formId: z.string().min(1) }),
);

const th =
	"px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider";

type FormRow = ReturnType<typeof useFormsData>["value"]["forms"][number];

/** One table of forms; surveys also show who may answer them. */
const FormsTable = component$<{
	forms: FormRow[];
	basePath: string;
	showVisibility?: boolean;
	testId: string;
}>(({ forms, basePath, showVisibility, testId }) => {
	const duplicate = useDuplicateForm();
	return (
		<AdminTable>
			<thead class="bg-gray-50" data-testid={testId}>
				<tr>
					<th class={th}>{t("admin.forms.edit.title")}</th>
					{showVisibility && (
						<th class={th}>{t("admin.forms.edit.visibility")}</th>
					)}
					<th class={th}>{t("admin.forms.updated")}</th>
					<th class={th}>{t("admin.forms.responses.responses")}</th>
					<th class={th}>{t("admin.forms.actions")}</th>
				</tr>
			</thead>
			<tbody class="bg-white divide-y divide-gray-200">
				{forms.map((form) => (
					<tr key={form.id} data-form-id={form.id}>
						<td class="px-6 py-4 font-medium">
							{form.title}
							{form.purpose && (
								<span
									class={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
										form.empty
											? "bg-amber-100 text-amber-800"
											: "bg-green-100 text-green-800"
									}`}
									data-testid="workflow-form-state"
								>
									{form.empty
										? t("admin.forms.emptySkipped")
										: t("admin.forms.inUse")}
								</span>
							)}
							{form.responses > 0 && (
								<span
									class="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600"
									title={t("admin.forms.thisFormHasAnswersIts")}
								>
									{t("admin.forms.locked")}
								</span>
							)}
						</td>
						{showVisibility && (
							<td class="px-6 py-4 text-sm text-gray-700">
								{form.visibility === "public"
									? t("admin.forms.edit.public")
									: t("admin.forms.edit.privateLoginRequired")}
							</td>
						)}
						<td class="px-6 py-4 text-sm text-gray-500">
							{formatDate(form.updatedAt)}
						</td>
						<td class="px-6 py-4 text-sm text-gray-700">{form.responses}</td>
						<td class="px-6 py-4 text-sm">
							<div class="flex gap-3 items-center">
								{form.publicPath && (
									<Link
										href={form.publicPath}
										class="text-blue-600 hover:text-blue-900"
									>
										{t("admin.forms.open")}
									</Link>
								)}
								<Link
									href={`${basePath}/${form.id}/responses`}
									class="text-blue-600 hover:text-blue-900"
								>
									{t("admin.forms.responses.responses")}
								</Link>
								<Link
									href={`${basePath}/${form.id}/edit`}
									class="text-blue-600 hover:text-blue-900"
								>
									{t("admin.forms.edit")}
								</Link>
								{!form.purpose && (
									<Form action={duplicate}>
										<input type="hidden" name="formId" value={form.id} />
										<button
											type="submit"
											class="text-gray-600 hover:text-gray-900"
										>
											{t("admin.forms.duplicate")}
										</button>
									</Form>
								)}
							</div>
						</td>
					</tr>
				))}
			</tbody>
		</AdminTable>
	);
});

/**
 * Two parts: the workflow forms (on the organisation only: one per workflow, asked at its step
 * while it has questions) and the surveys people fill in on the site.
 */
export default component$(() => {
	const data = useFormsData();
	const workflowForms = data.value.forms.filter((f) => f.purpose);
	const surveys = data.value.forms.filter((f) => !f.purpose);

	return (
		<div>
			<PageHeader title={t("admin.forms.title")} intro={t("admin.forms.intro")}>
				<div q:slot="actions">
					<Button href={`${data.value.basePath}/new`}>
						{t("admin.forms.newForm")}
					</Button>
				</div>
			</PageHeader>

			{workflowForms.length > 0 && (
				<section class="mb-10" data-testid="workflow-forms">
					<h2 class="text-lg font-semibold text-gray-900">
						{t("admin.forms.workflowForms")}
					</h2>
					<p class="mt-1 mb-4 text-sm text-gray-600">
						{t("admin.forms.workflowIntro")}
					</p>
					{workflowForms.length > 0 && (
						<FormsTable
							forms={workflowForms}
							basePath={data.value.basePath}
							testId="workflow-forms-table"
						/>
					)}
				</section>
			)}

			<section data-testid="surveys">
				<h2 class="text-lg font-semibold text-gray-900">
					{t("admin.forms.surveys")}
				</h2>
				<p class="mt-1 mb-4 text-sm text-gray-600">
					{t("admin.forms.surveysIntro")}
				</p>
				{surveys.length === 0 ? (
					<div class="bg-white shadow-sm rounded-lg p-8 text-center">
						<p class="text-gray-500">{t("admin.forms.noSurveysYet")}</p>
					</div>
				) : (
					<FormsTable
						forms={surveys}
						basePath={data.value.basePath}
						showVisibility
						testId="surveys-table"
					/>
				)}
			</section>
		</div>
	);
});
