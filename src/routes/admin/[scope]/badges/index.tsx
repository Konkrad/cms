import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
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
			<div class="flex items-center justify-between mb-6">
				<h2 class="text-2xl font-bold text-gray-800">
					{t("admin.badges.title")}
				</h2>
			</div>
			<p class="text-sm text-gray-500 mb-6">{t("admin.badges.intro")}</p>

			{createAction.value?.failed && (
				<div class="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
					{String(
						(createAction.value as any).fieldErrors ??
							t("admin.badges.somethingWentWrong"),
					)}
				</div>
			)}

			<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
				{/* Existing definitions */}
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
										<div class="flex items-center gap-2 flex-wrap">
											<span class="text-sm font-medium text-gray-900">
												{def.label}
											</span>
										</div>
										<div class="text-xs text-gray-400 font-mono mt-0.5">
											{def.slug}
										</div>
										{def.description && (
											<div class="text-xs text-gray-500 mt-0.5">
												{def.description}
											</div>
										)}
									</div>
									<Form action={deleteAction} class="shrink-0">
										<input type="hidden" name="definitionId" value={def.id} />
										<button
											type="submit"
											preventdefault:click
											class="text-xs text-red-500 hover:text-red-700"
											onClick$={(e) => {
												if (
													!confirm(
														t("admin.badges.confirmDelete", {
															label: def.label,
														}),
													)
												)
													return;
												(e.target as HTMLElement)
													.closest("form")
													?.requestSubmit();
											}}
										>
											{t("admin.badges.delete")}
										</button>
									</Form>
								</li>
							))}
						</ul>
					)}
				</div>

				{/* Add new definition */}
				<div class="bg-white rounded-lg shadow-sm p-5">
					<h3 class="text-base font-medium text-gray-900 mb-4">
						{t("admin.badges.addNew")}
					</h3>
					<Form action={createAction} class="space-y-4">
						<div>
							<label
								for="badge-label"
								class="block text-sm font-medium text-gray-700 mb-1"
							>
								{t("admin.badges.label")}
							</label>
							<input
								type="text"
								id="badge-label"
								name="label"
								required
								placeholder={t("admin.badges.labelPlaceholder")}
								class="w-full border rounded-md px-3 py-2 text-sm"
							/>
						</div>
						<div>
							<label
								for="badge-slug"
								class="block text-sm font-medium text-gray-700 mb-1"
							>
								{t("admin.badges.slug")}
								<span class="ml-1 text-gray-400 font-normal">
									{t("admin.badges.lowercaseHyphensOnly")}
								</span>
							</label>
							<input
								type="text"
								id="badge-slug"
								name="slug"
								required
								placeholder={t("admin.badges.slugPlaceholder")}
								class="w-full border rounded-md px-3 py-2 text-sm font-mono"
							/>
						</div>
						<div>
							<label
								for="badge-description"
								class="block text-sm font-medium text-gray-700 mb-1"
							>
								{t("admin.badges.descriptionOptional")}
							</label>
							<input
								type="text"
								id="badge-description"
								name="description"
								placeholder={t("admin.badges.shownOnMemberProfile")}
								class="w-full border rounded-md px-3 py-2 text-sm"
							/>
						</div>
						<button
							type="submit"
							class="w-full bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
						>
							{t("admin.badges.add")}
						</button>
					</Form>
				</div>
			</div>
		</div>
	);
});
