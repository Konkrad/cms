import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { AdminTable } from "~/components/ui/AdminTable/AdminTable";
import { Badge } from "~/components/ui/Badge/Badge";
import { Input } from "~/components/ui/Input/Input";
import { TextArea } from "~/components/ui/TextArea/TextArea";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import { FormDialog } from "~/core/admin/FormDialog/FormDialog";
import {
	FilterRow,
	PageHeader,
	ROW_MENU_DANGER,
	RowMenu,
} from "~/core/admin/Frame/Frame";
import { SearchBar } from "~/core/admin/SearchBar/SearchBar";
import { t } from "~/core/i18n";
import {
	ManualRedirectError,
	manualRedirectsService,
} from "~/core/router/manual-redirects.service";
import { requireSystemAdmin } from "~/core/scopes/access";

export const useRedirectsData = routeLoader$(async (event) => {
	await requireSystemAdmin(event);
	const search = event.url.searchParams.get("search") ?? "";
	const redirects = await manualRedirectsService.list(search);
	return { search, redirects };
});

export const useSaveRedirect = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		try {
			await manualRedirectsService.save(data.from, data.to);
		} catch (error) {
			if (error instanceof ManualRedirectError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true };
	},
	zod$({ from: z.string().min(1), to: z.string().min(1) }),
);

export const useImportRedirects = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		const result = await manualRedirectsService.importText(data.lines);
		if (result.problems.length > 0) {
			return event.fail(400, {
				message: [
					t("admin.redirects.importFailed"),
					...result.problems.map((p) =>
						t("admin.redirects.importLineProblem", {
							line: p.line,
							message: p.message,
						}),
					),
				].join(" "),
			});
		}
		return { success: true, imported: result.imported };
	},
	zod$({ lines: z.string().min(1) }),
);

export const useDeleteRedirect = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		await manualRedirectsService.remove(data.fromPath);
		return { success: true };
	},
	zod$({ fromPath: z.string().min(1) }),
);

export default component$(() => {
	const data = useRedirectsData();
	const saveAction = useSaveRedirect();
	const importAction = useImportRedirects();
	const deleteAction = useDeleteRedirect();
	const d = data.value;

	return (
		<div>
			<PageHeader
				title={t("admin.redirects.title")}
				intro={t("admin.redirects.intro")}
			>
				<div q:slot="actions">
					<FormDialog
						label={t("admin.redirects.import")}
						submitLabel={t("admin.redirects.importSubmit")}
						action={importAction}
						variant="secondary"
						testId="import-redirects"
					>
						<TextArea
							name="lines"
							required
							rows={10}
							label={t("admin.redirects.importLines")}
							placeholder={
								"/old/page.html,/new/page\n/blog?p=12,https://example.org/"
							}
						/>
						<p class="text-xs text-gray-500">
							{t("admin.redirects.importHint")}
						</p>
					</FormDialog>
					<FormDialog
						label={t("admin.redirects.add")}
						submitLabel={t("admin.redirects.add")}
						action={saveAction}
						testId="new-redirect"
					>
						<Input
							type="text"
							name="from"
							required
							placeholder="/old/page.html"
							label={t("admin.redirects.from")}
						/>
						<Input
							type="text"
							name="to"
							required
							placeholder="/germany/berlin/events/summer-party"
							label={t("admin.redirects.to")}
						/>
					</FormDialog>
				</div>
			</PageHeader>

			<FilterRow>
				<SearchBar value={d.search} />
			</FilterRow>

			<AdminTable
				testId="redirects-table"
				columns={[
					{ label: t("admin.redirects.from") },
					{ label: t("admin.redirects.to") },
					{ label: t("admin.redirects.actions"), srOnly: true },
				]}
				empty={d.redirects.length === 0 ? t("admin.redirects.none") : null}
			>
				<tbody>
					{d.redirects.map((r) => (
						<tr key={r.fromPath}>
							<td class="font-mono text-xs break-all">{r.fromPath}</td>
							<td class="text-xs break-all">
								{r.targetUrl ?? (
									<Badge variant="error">
										{t("admin.redirects.targetGone")}
									</Badge>
								)}
							</td>
							<td class="text-right">
								<RowMenu name={r.fromPath}>
									<Form action={deleteAction}>
										<input type="hidden" name="fromPath" value={r.fromPath} />
										<ConfirmButton
											question={t("admin.redirects.confirmDelete", {
												from: r.fromPath,
											})}
											label={t("admin.redirects.delete")}
											class={ROW_MENU_DANGER}
										>
											{t("admin.redirects.delete")}
										</ConfirmButton>
									</Form>
								</RowMenu>
							</td>
						</tr>
					))}
				</tbody>
			</AdminTable>
		</div>
	);
});
