import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { Button } from "~/components/ui/Button";
import { PageHeader } from "~/core/admin/Frame/Frame";
import { formResultsService } from "~/core/forms/form-results.service";
import { formatDate, t } from "~/core/i18n";
import { AdminTable } from "~/core/ui";
import {
	buildFormsAdminBasePath,
	getOwnForm,
	resolveFormsAdminScope,
} from "../../_utils";
import { buildResponseColumns, getAnswerValue } from "./_response-pivot";

export const useResponses = routeLoader$(async (event) => {
	const { scope } = await resolveFormsAdminScope(event);
	const basePath = buildFormsAdminBasePath(event.params.scope);

	const form = await getOwnForm(scope, event.params.id);
	if (!form) {
		throw event.redirect(302, basePath);
	}

	const responses = await formResultsService.getByForm(form.id);
	const questionColumns = buildResponseColumns(form.schema, responses as any);

	return {
		form,
		responses,
		questionColumns,
		basePath,
		csvPath: `${basePath}/${form.id}/responses/export.csv`,
	};
});

export default component$(() => {
	const data = useResponses();

	return (
		<div>
			<PageHeader
				title={t("admin.forms.responses.responses")}
				intro={data.value.form.title}
			>
				<Button q:slot="actions" href={data.value.csvPath} variant="secondary">
					{t("admin.forms.responses.exportCsv")}
				</Button>
				<Button
					q:slot="actions"
					href={`${data.value.basePath}/${data.value.form.id}/edit`}
					variant="secondary"
				>
					{t("admin.forms.responses.editForm")}
				</Button>
			</PageHeader>

			<AdminTable
				columns={[
					{ label: t("admin.forms.responses.submitted") },
					...data.value.questionColumns.map((c) => ({ label: c.label })),
				]}
				empty={
					data.value.responses.length > 0
						? null
						: t("admin.forms.responses.noResponsesYet")
				}
			>
				<tbody>
					{data.value.responses.map((response) => (
						<tr key={response.id}>
							<td class="text-gray-700">
								{formatDate(response.createdAt, "dateTime")}
							</td>
							{data.value.questionColumns.map((column) => (
								<td key={column.key} class="text-gray-700 align-top">
									{getAnswerValue(
										response.answers as Record<string, any>,
										column.key,
									) || "-"}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</AdminTable>
		</div>
	);
});
