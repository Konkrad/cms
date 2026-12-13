import { component$ } from "@qwik.dev/core";
import {
	Form,
	Link,
	routeAction$,
	routeLoader$,
	z,
	zod$,
} from "@qwik.dev/router";
import { ConfirmButton } from "~/core/admin/ConfirmButton/ConfirmButton";
import { FilterRow, PageHeader } from "~/core/admin/Frame/Frame";
import { PAGE_SIZE, Pagination } from "~/core/admin/Pagination/Pagination";
import { SearchBar } from "~/core/admin/SearchBar/SearchBar";
import { notesService } from "~/core/content/notes.service";
import { formatDate, t } from "~/core/i18n";
import { ReviewStatusBadge } from "~/core/reviews/ReviewStatusBadge";
import { withReviewStatus } from "~/core/reviews/reviews";
import { adminUrl } from "~/core/router/scope-path";
import {
	ADMIN_ACCESS,
	isWithinScope,
	requireScopeRole,
} from "~/core/scopes/access";
import { scopesService } from "~/core/scopes/scopes.service";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { AdminTable, Button, ROW_MENU_DANGER, RowMenu } from "~/core/ui";

export const useNotes = routeLoader$(async (event) => {
	const { scope } = await requireScopeRole(event, ADMIN_ACCESS);
	const { url } = event;
	const isRoot = scope.parentId === null;
	const search = url.searchParams.get("search")?.trim() ?? "";
	const page = Math.max(
		1,
		parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
	);

	const { total, items } = await notesService.adminList({
		// The root lists every note; other scopes their own and their subtree's.
		scopeIds: isRoot ? null : await scopesService.subtreeIds(scope.id),
		search,
		limit: PAGE_SIZE,
		offset: (page - 1) * PAGE_SIZE,
	});

	return assertNoPrivateFields({
		notes: await withReviewStatus("note", items),
		total,
		page,
		pageSize: PAGE_SIZE,
		search,
		isRoot,
		base: adminUrl(scope.path),
	});
});

export const useDeleteNote = routeAction$(
	async (data, event) => {
		const { scope } = await requireScopeRole(event, ADMIN_ACCESS);
		const target = await notesService.getById(data.noteId);
		if (!target) throw event.error(404, "Note not found");
		if (!(await isWithinScope(scope, target.scopeId)))
			throw event.error(403, "Forbidden");
		await notesService.delete(target.id);
		return { success: true };
	},
	zod$({ noteId: z.string().min(1) }),
);

export default component$(() => {
	const data = useNotes();
	const deleteNote = useDeleteNote();
	const totalPages = Math.ceil(data.value.total / data.value.pageSize);

	return (
		<div>
			<PageHeader
				title={
					data.value.isRoot
						? t("admin.notes.allNotes")
						: t("admin.notes.groupNotes")
				}
			>
				<Button q:slot="actions" href={`${data.value.base}/notes/new`}>
					{t("admin.notes.newNote")}
				</Button>
			</PageHeader>

			<FilterRow>
				<SearchBar
					value={data.value.search}
					placeholder={t("admin.notes.searchNotes")}
				/>
			</FilterRow>

			<AdminTable
				empty={
					data.value.notes.length === 0
						? data.value.search
							? t("admin.notes.noNotesMatching", {
									search: data.value.search,
								})
							: t("admin.notes.noNotesYet")
						: null
				}
				columns={[
					{ label: t("admin.notes.note") },
					{ label: t("admin.notes.author") },
					{ label: t("admin.notes.published") },
					{ label: t("admin.notes.actions") },
				]}
			>
				<tbody>
					{data.value.notes.map((note) => (
						<tr key={note.id} class="hover:bg-gray-50">
							<td class="text-gray-900">
								<div class="line-clamp-2">{note.excerpt}</div>
							</td>
							<td class="whitespace-nowrap text-gray-900">
								{note.author.name} {note.author.familyName}
							</td>
							<td class="whitespace-nowrap text-gray-500">
								{note.publishedAt ? (
									formatDate(note.publishedAt)
								) : (
									<ReviewStatusBadge review={note.review} />
								)}
							</td>
							<td class="whitespace-nowrap font-medium">
								<div class="flex items-center gap-4">
									<Link
										href={`${data.value.base}/notes/${note.id}/edit`}
										class="text-blue-600 hover:text-blue-900"
									>
										{t("admin.notes.edit")}
									</Link>
									<RowMenu name={note.excerpt.slice(0, 40)}>
										<Form action={deleteNote}>
											<input type="hidden" name="noteId" value={note.id} />
											<ConfirmButton
												question={t("admin.notes.confirmDelete")}
												label={t("admin.notes.delete")}
												class={ROW_MENU_DANGER}
											>
												{t("admin.notes.delete")}
											</ConfirmButton>
										</Form>
									</RowMenu>
								</div>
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
});
