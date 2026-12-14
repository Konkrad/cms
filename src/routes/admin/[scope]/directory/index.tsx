import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { Pagination } from "~/core/admin/Pagination/Pagination";
import { SearchBar } from "~/core/admin/SearchBar/SearchBar";
import {
	DIRECTORY_PAGE_SIZE,
	directoryService,
} from "~/core/directory/directory.service";
import {
	directoryResults,
	filterHref,
	parseDirectoryQuery,
} from "~/core/directory/directory-query";
import { t } from "~/core/i18n";
import {
	ADMIN_ACCESS,
	getSubtreeIds,
	requireScopeRole,
} from "~/core/scopes/access";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminTable, FilterRow, PageHeader, ViewSelect } from "~/core/ui";

/**
 * The managers' member directory (#148): members with a tier of this scope and below (the
 * organisation: all of them), found also by values marked for managers and by every option of
 * the modules' filters. Public profiles only (no emails).
 */
export const useAdminDirectory = routeLoader$(async (event) => {
	const { scope } = await requireScopeRole(event, ADMIN_ACCESS);
	const viewer = {
		level: "managers" as const,
		scopeIds: scope.parentId ? await getSubtreeIds(scope.id) : undefined,
	};
	const filters = await directoryService.filters(viewer);
	const query = parseDirectoryQuery(event.url.searchParams, filters, "search");
	const result = await directoryService.search(viewer, query);
	return assertNoPrivateFields({
		filters: filters.map((f) => {
			const current = event.url.searchParams.get(f.param);
			return {
				param: f.param,
				title: f.title,
				current: filterHref(event.url, f.param, current),
				options: [
					{
						href: filterHref(event.url, f.param, null),
						label: t("admin.directory.any"),
					},
					...f.options.map((o) => ({
						href: filterHref(event.url, f.param, o.value),
						label: o.count === undefined ? o.label : `${o.label} (${o.count})`,
					})),
				],
			};
		}),
		...directoryResults(event.url, query, result),
	});
});

export default component$(() => {
	const data = useAdminDirectory();
	const d = data.value;
	return (
		<div>
			<PageHeader
				title={t("admin.directory.title")}
				intro={t("admin.directory.intro")}
			/>
			<FilterRow>
				<SearchBar value={d.name} placeholder={t("admin.directory.byName")} />
				{d.filters.map((f) => (
					<ViewSelect
						key={f.param}
						label={f.title}
						options={f.options}
						current={f.current}
						testId={`directory-${f.param}`}
					/>
				))}
			</FilterRow>
			<AdminTable
				testId="directory-table"
				columns={[
					{ label: t("admin.directory.person") },
					{ label: t("admin.directory.roleAndPlace") },
				]}
				empty={
					!d.searched
						? t("admin.directory.pickCriterion", { min: d.minName })
						: d.people.length === 0
							? t("admin.directory.noMatch")
							: null
				}
			>
				<tbody>
					{d.people.map((p) => (
						<tr key={p.id} data-person={p.id}>
							<td>
								<a
									href={p.profileUrl}
									class="font-medium text-gray-900 hover:underline"
								>
									{`${p.name} ${p.familyName}`.trim()}
								</a>
							</td>
							<td class="text-gray-600">{p.line}</td>
						</tr>
					))}
				</tbody>
				{d.total > DIRECTORY_PAGE_SIZE && (
					<Pagination
						q:slot="footer"
						page={d.page}
						totalPages={d.pageCount}
						total={d.total}
						pageSize={DIRECTORY_PAGE_SIZE}
					/>
				)}
			</AdminTable>
		</div>
	);
});
