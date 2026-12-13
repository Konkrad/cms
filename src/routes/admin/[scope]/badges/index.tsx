import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { Input } from "~/components/ui/Input/Input";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import { FormDialog } from "~/core/admin/FormDialog/FormDialog";
import { PageHeader, ROW_MENU_DANGER, RowMenu } from "~/core/admin/Frame/Frame";
import { badgesService } from "~/core/badges/badges.service";
import { t } from "~/core/i18n";
import { requireSystemAdmin } from "~/core/scopes/access";

export const useBadgesData = routeLoader$(async (event) => {
	await requireSystemAdmin(event);
	const definitions = await badgesService.getDefinitions();
	return { definitions };
});

export const useCreateDefinition = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		await badgesService.createDefinition(data as any);
		return { success: true };
	},
	zod$({
		slug: z
			.string()
			.min(1)
			.regex(/^[a-z0-9-]+$/, t("admin.badges.slugFormat")),
		label: z.string().min(1),
		description: z.string().optional(),
	}),
);

export const useDeleteDefinition = routeAction$(
	async (data, event) => {
		await requireSystemAdmin(event);
		await badgesService.deleteDefinition(data.definitionId);
		return { success: true };
	},
	zod$({ definitionId: z.string().uuid() }),
);

export default component$(() => {
	const data = useBadgesData();
	const createAction = useCreateDefinition();
	const deleteAction = useDeleteDefinition();

	return (
		<div>
			<PageHeader
				title={t("admin.badges.title")}
				intro={t("admin.badges.intro")}
			>
				<div q:slot="actions">
					<FormDialog
						label={t("admin.badges.add")}
						submitLabel={t("admin.badges.add")}
						action={createAction}
						testId="new-badge"
					>
						<Input
							type="text"
							id="badge-label"
							name="label"
							required
							placeholder={t("admin.badges.labelPlaceholder")}
							label={t("admin.badges.label")}
						/>
						<Input
							type="text"
							id="badge-slug"
							name="slug"
							required
							placeholder={t("admin.badges.slugPlaceholder")}
							label={`${t("admin.badges.slug")} ${t("admin.badges.lowercaseHyphensOnly")}`}
						/>
						<Input
							type="text"
							id="badge-description"
							name="description"
							placeholder={t("admin.badges.shownOnMemberProfile")}
							label={t("admin.badges.descriptionOptional")}
						/>
					</FormDialog>
				</div>
			</PageHeader>

			<div class="bg-white rounded-lg shadow-sm overflow-x-auto">
				<div class="px-5 py-3 bg-gray-50 border-b text-sm font-medium text-gray-700">
					{t("admin.badges.defined", {
						count: data.value.definitions.length,
					})}
				</div>
				{data.value.definitions.length === 0 ? (
					<div class="px-5 py-8 text-center text-gray-400 text-sm">
						{t("admin.badges.none")}
					</div>
				) : (
					<ul class="divide-y divide-gray-100">
						{data.value.definitions.map((def) => (
							<li
								key={def.id}
								class="px-5 py-3 flex items-start justify-between gap-3"
							>
								<div class="flex-1 min-w-0">
									<span class="text-sm font-medium text-gray-900">
										{def.label}
									</span>
									<div class="text-xs text-gray-400 font-mono mt-0.5">
										{def.slug}
									</div>
									{def.description && (
										<div class="text-xs text-gray-500 mt-0.5">
											{def.description}
										</div>
									)}
								</div>
								<RowMenu name={def.label}>
									<Form action={deleteAction}>
										<input type="hidden" name="definitionId" value={def.id} />
										<ConfirmButton
											question={t("admin.badges.confirmDelete", {
												label: def.label,
											})}
											label={t("admin.badges.delete")}
											class={ROW_MENU_DANGER}
										>
											{t("admin.badges.delete")}
										</ConfirmButton>
									</Form>
								</RowMenu>
							</li>
						))}
					</ul>
				)}
			</div>
		</div>
	);
});
