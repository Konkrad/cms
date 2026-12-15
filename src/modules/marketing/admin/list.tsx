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
	ROW_MENU_DANGER,
	RowMenu,
	SearchBar,
	t,
} from "~/core/ui";
import type { PostStatus } from "../format-ids";
import { marketingService } from "../service";
import type { MarketingListData } from "./list-data";

export const useDeletePiece = routeAction$(
	async (data, event) => {
		const { scope } = await requireModuleAdmin(event, { module: "marketing" });
		await requireWithinScope(
			event,
			scope,
			await marketingService.getById(data.pieceId),
		);
		await marketingService.delete(data.pieceId);
		return { success: true };
	},
	zod$({ pieceId: z.string().uuid() }),
);

export const useRetryPost = routeAction$(
	async (data, event) => {
		const { scope } = await requireModuleAdmin(event, { module: "marketing" });
		const post = await marketingService.getPost(data.postId);
		await requireWithinScope(
			event,
			scope,
			post && (await marketingService.getById(post.pieceId)),
		);
		await marketingService.retry(data.postId);
		return { success: true };
	},
	zod$({ postId: z.string().uuid() }),
);

const STATUS_CLASS: Record<PostStatus | "draft", string> = {
	draft: "bg-gray-100 text-gray-700",
	planned: "bg-blue-100 text-blue-800",
	sending: "bg-blue-100 text-blue-800",
	in_review: "bg-yellow-100 text-yellow-800",
	published: "bg-green-100 text-green-800",
	failed: "bg-red-100 text-red-800",
};

const STATUS_LABEL: Record<PostStatus | "draft", () => string> = {
	draft: () => t("marketing.status.draft"),
	planned: () => t("marketing.status.planned"),
	sending: () => t("marketing.status.sending"),
	in_review: () => t("marketing.status.inReview"),
	published: () => t("marketing.status.published"),
	failed: () => t("marketing.status.failed"),
};

export const AdminMarketingList = component$<{ data: MarketingListData }>(
	({ data }) => {
		const remove = useDeletePiece();
		const retry = useRetryPost();

		return (
			<div class="space-y-6">
				<PageHeader
					title={t("marketing.admin.title")}
					intro={t("marketing.admin.intro")}
				/>

				<div>
					<Button href={`${data.base}/new`}>
						{t("marketing.admin.newPiece")}
					</Button>
				</div>

				<FilterRow>
					<SearchBar
						value={data.search}
						placeholder={t("marketing.admin.search")}
					/>
				</FilterRow>

				<AdminTable
					empty={data.rows.length === 0 ? t("marketing.admin.empty") : null}
					columns={[
						{ label: t("marketing.admin.item") },
						{ label: t("marketing.admin.format") },
						{ label: t("marketing.admin.when") },
						{ label: t("marketing.admin.channels") },
						{ label: t("marketing.admin.actions") },
					]}
				>
					<tbody>
						{data.rows.map((row) => (
							<tr key={`${row.kind}-${row.id}`} data-testid="marketing-row">
								<td>
									<div class="text-sm font-medium text-gray-900">
										{row.title || row.excerpt}
									</div>
									{row.title && (
										<div class="text-sm text-gray-500">{row.excerpt}</div>
									)}
								</td>
								<td class="whitespace-nowrap text-gray-700">{row.format}</td>
								<td class="whitespace-nowrap text-gray-700">
									{row.when
										? formatDate(row.when, "dateTime")
										: t("marketing.admin.draft")}
								</td>
								<td>
									<div class="flex flex-wrap gap-2">
										{row.chips.map((chip) => (
											<span
												key={`${chip.label}-${chip.postId}`}
												title={chip.error ?? undefined}
												class={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CLASS[chip.status]}`}
											>
												{chip.url ? (
													<a href={chip.url} target="_blank" rel="noopener">
														{chip.label}
													</a>
												) : (
													chip.label
												)}
												{" · "}
												{STATUS_LABEL[chip.status]()}
												{chip.status === "failed" && chip.postId && (
													<Form action={retry} class="inline">
														<input
															type="hidden"
															name="postId"
															value={chip.postId}
														/>
														<button type="submit" class="underline">
															{t("marketing.admin.retry")}
														</button>
													</Form>
												)}
											</span>
										))}
									</div>
								</td>
								<td class="whitespace-nowrap font-medium">
									<div class="flex items-center gap-4">
										<Link
											href={row.editHref}
											class="text-blue-600 hover:text-blue-900"
										>
											{t("marketing.admin.edit")}
										</Link>
										{row.kind === "piece" && (
											<RowMenu name={row.title}>
												<Form action={remove}>
													<input type="hidden" name="pieceId" value={row.id} />
													<ConfirmButton
														question={t("marketing.admin.deleteQuestion")}
														label={t("marketing.admin.delete")}
														class={ROW_MENU_DANGER}
													>
														{t("marketing.admin.delete")}
													</ConfirmButton>
												</Form>
											</RowMenu>
										)}
									</div>
								</td>
							</tr>
						))}
					</tbody>
				</AdminTable>
			</div>
		);
	},
);
