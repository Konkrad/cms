import { component$ } from "@qwik.dev/core";
import { Form, Link, routeAction$, z, zod$ } from "@qwik.dev/router";
import { requireModuleAdmin, requireWithinScope } from "~/core";
import {
	AdminTable,
	Button,
	ConfirmButton,
	FilterRow,
	formatDate,
	PageHeader,
	Pagination,
	ROW_MENU_DANGER,
	RowMenu,
	SearchBar,
	t,
} from "~/core/ui";
import { dealsService } from "../service";
import type { AdminDealsData } from "./list-data";

export const useDeleteDeal = routeAction$(
	async (data, event) => {
		const { scope } = await requireModuleAdmin(event, { module: "deals" });
		await requireWithinScope(
			event,
			scope,
			await dealsService.getById(data.dealId),
		);
		await dealsService.delete(data.dealId);
		return { success: true };
	},
	zod$({ dealId: z.string().uuid() }),
);

export const AdminDealsList = component$<{ data: AdminDealsData }>(
	({ data }) => {
		const deleteAction = useDeleteDeal();
		const now = new Date();
		const totalPages = Math.ceil(data.total / data.pageSize);

		return (
			<div>
				<PageHeader title={t("deals.admin.list.deals")}>
					<Button q:slot="actions" href={`${data.adminBase}/deals/new`}>
						{t("deals.admin.list.addDeal")}
					</Button>
				</PageHeader>
				<FilterRow>
					<SearchBar
						value={data.search}
						placeholder={t("deals.admin.list.searchByName")}
					/>
				</FilterRow>

				<AdminTable
					empty={
						data.deals.length === 0
							? data.search
								? t("deals.admin.list.noDealsMatching", {
										search: data.search,
									})
								: t("deals.admin.list.noDealsYetAddYour")
							: null
					}
					columns={[
						{ label: t("deals.admin.list.name") },
						{ label: t("deals.admin.list.steps") },
						{ label: t("deals.admin.list.validUntil") },
						{ label: t("deals.admin.list.actions") },
					]}
				>
					<tbody>
						{data.deals.map((deal) => {
							const isExpired =
								deal.validUntil != null && new Date(deal.validUntil) < now;
							return (
								<tr key={deal.id} class="hover:bg-gray-50">
									<td>
										<div class="text-sm font-medium text-gray-900">
											{deal.name}
										</div>
										{deal.description && (
											<div class="text-sm text-gray-500 line-clamp-1">
												{deal.description}
											</div>
										)}
									</td>
									<td class="whitespace-nowrap text-gray-700">
										{t("deals.admin.list.step", {
											count: (deal.steps ?? []).length,
										})}
									</td>
									<td class="whitespace-nowrap">
										{deal.validUntil ? (
											<span
												class={
													isExpired
														? "text-red-600 font-medium"
														: "text-gray-700"
												}
											>
												{isExpired ? t("deals.admin.list.expired") : ""}
												{formatDate(deal.validUntil)}
											</span>
										) : (
											<span class="text-gray-400">
												{t("deals.admin.list.noExpiry")}
											</span>
										)}
									</td>
									<td class="whitespace-nowrap font-medium">
										<div class="flex items-center gap-4">
											<Link
												href={`${data.adminBase}/deals/${deal.id}/edit`}
												class="text-blue-600 hover:text-blue-900"
											>
												{t("deals.admin.list.edit")}
											</Link>
											<RowMenu name={deal.name}>
												<Form action={deleteAction}>
													<input type="hidden" name="dealId" value={deal.id} />
													<ConfirmButton
														question={t("deals.admin.list.deleteThisDeal")}
														label={t("deals.admin.list.delete")}
														class={ROW_MENU_DANGER}
													>
														{t("deals.admin.list.delete")}
													</ConfirmButton>
												</Form>
											</RowMenu>
										</div>
									</td>
								</tr>
							);
						})}
					</tbody>
					<Pagination
						q:slot="footer"
						page={data.page}
						totalPages={totalPages}
						total={data.total}
						pageSize={data.pageSize}
					/>
				</AdminTable>
			</div>
		);
	},
);
