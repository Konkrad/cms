import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import {
	AdminTable,
	Badge,
	Button,
	FilterRow,
	PageHeader,
	Pagination,
	SearchBar,
	t,
	ViewSelect,
} from "~/core/ui";
import type { AdminElectionsData } from "./data";
import { CYCLE_STATUS } from "./status";

/** The list's address with another chapter filter (search kept, back to page 1). */
function chapterHref(data: AdminElectionsData, chapter: string) {
	const params = new URLSearchParams();
	if (data.search) params.set("search", data.search);
	if (chapter) params.set("chapter", chapter);
	const query = params.toString();
	return `${data.adminBase}/elections${query ? `?${query}` : ""}`;
}

export const AdminElectionsList = component$<{ data: AdminElectionsData }>(
	({ data: loaded }) => {
		const data = { value: loaded };
		const totalPages = Math.ceil(data.value.total / data.value.pageSize);

		return (
			<div>
				<PageHeader title={t("elections.admin.list.elections")}>
					<Button q:slot="actions" href={`${loaded.adminBase}/elections/new`}>
						{t("elections.admin.list.newElectionCycle")}
					</Button>
				</PageHeader>
				<FilterRow>
					<SearchBar
						value={data.value.search}
						placeholder={t("elections.admin.list.searchByTitle")}
					/>
					{loaded.chapters && loaded.chapters.length > 1 && (
						<ViewSelect
							label={t("elections.admin.list.chapter")}
							testId="elections-chapter"
							current={chapterHref(loaded, loaded.chapter)}
							options={[
								{
									href: chapterHref(loaded, ""),
									label: t("elections.admin.list.allChapters"),
								},
								...loaded.chapters.map((c) => ({
									href: chapterHref(loaded, c.id),
									label: c.name,
								})),
							]}
						/>
					)}
				</FilterRow>

				<AdminTable
					empty={
						data.value.cycles.length === 0
							? data.value.search
								? t("elections.admin.list.noElectionsMatching", {
										search: data.value.search,
									})
								: t("elections.admin.list.noElectionCyclesYet")
							: null
					}
					columns={[
						{ label: t("elections.admin.list.title") },
						...(loaded.chapters
							? [{ label: t("elections.admin.list.chapter") }]
							: []),
						{ label: t("elections.admin.list.year") },
						{ label: t("elections.admin.list.status") },
						{ label: t("elections.admin.list.requiredTier") },
						{ label: t("elections.admin.list.actions") },
					]}
				>
					<tbody>
						{data.value.cycles.map((cycle) => (
							<tr key={cycle.id} class="hover:bg-gray-50">
								<td class="font-medium text-gray-900">{cycle.title}</td>
								{loaded.chapters && (
									<td class="text-gray-700" data-testid="election-chapter">
										{cycle.chapterName}
									</td>
								)}
								<td class="text-gray-700">{cycle.year}</td>
								<td>
									{CYCLE_STATUS[cycle.status] && (
										<Badge variant={CYCLE_STATUS[cycle.status].variant}>
											{CYCLE_STATUS[cycle.status].label()}
										</Badge>
									)}
								</td>
								<td class="text-gray-500 capitalize">
									{cycle.requiredMembershipTier ??
										t("elections.admin.list.none")}
								</td>
								<td>
									<Link
										href={`${loaded.adminBase}/elections/${cycle.id}`}
										class="text-blue-600 hover:text-blue-900"
									>
										{t("elections.admin.list.manage")}
									</Link>
								</td>
							</tr>
						))}
					</tbody>
					<Pagination
						q:slot="footer"
						page={data.value.page}
						totalPages={totalPages}
						total={data.value.total}
						pageSize={data.value.pageSize}
					/>
				</AdminTable>
			</div>
		);
	},
);
