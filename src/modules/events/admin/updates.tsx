import { component$ } from "@qwik.dev/core";
import {
	Form,
	type RequestEventAction,
	routeAction$,
	z,
	zod$,
} from "@qwik.dev/router";
import {
	articleFormSchema,
	articles,
	ContentInputError,
	noteFormSchema,
	notes,
} from "~/core";
import {
	ArticleForm,
	Button,
	Card,
	ConfirmButton,
	type ContentFormResult,
	FormCard,
	formatDate,
	NoteForm,
	ROW_MENU_DANGER,
	RowMenu,
	t,
	VISIBILITY_LABELS,
} from "~/core/ui";
import { requireAdminEvent } from "./event-guards";
import type {
	AdminEventUpdateNewData,
	AdminEventUpdatesData,
} from "./updates-data";

/**
 * An event's Updates tab (spec 5.2): organisers write notes ("Doors open at 18:00") and
 * articles (the announcement, the recap) about the event. Both are core content with the event
 * as subject: they show under the event on its page, and in the news listings.
 */

/** The event as the subject; the subject field of the generic forms is ignored. */
const aboutEvent = (id: string) => ({
	subjectType: "events:event",
	subjectId: id,
});

/** Saves, then back to the Updates tab, which lists it (with "In review" when it waits). */
async function saved(
	requestEvent: RequestEventAction,
	updatesHref: string,
	write: () => Promise<{ inReview: boolean }>,
): Promise<ContentFormResult> {
	try {
		await write();
	} catch (error) {
		if (error instanceof ContentInputError)
			return { success: false, error: error.message };
		throw error;
	}
	throw requestEvent.redirect(303, updatesHref);
}

const updatesHrefOf = (adminBase: string, eventId: string) =>
	`${adminBase}/events/${eventId}/updates`;

export const useCreateEventNote = routeAction$(async (data, requestEvent) => {
	const { user, event, adminBase } = await requireAdminEvent(requestEvent);
	return saved(requestEvent, updatesHrefOf(adminBase, event.id), () =>
		notes.create({
			scopeId: event.scopeId,
			...aboutEvent(event.id),
			body: data.body,
			visibility: data.visibility,
			authorId: user.id,
		}),
	);
}, zod$(noteFormSchema));

export const useCreateEventArticle = routeAction$(
	async (data, requestEvent) => {
		const { user, event, adminBase } = await requireAdminEvent(requestEvent);
		return saved(requestEvent, updatesHrefOf(adminBase, event.id), () =>
			articles.create({
				scopeId: event.scopeId,
				...aboutEvent(event.id),
				title: data.title,
				featuredImage: data.featuredImage || null,
				body: data.body,
				visibility: data.visibility,
				authorId: user.id,
			}),
		);
	},
	zod$(articleFormSchema),
);

export const useDeleteEventUpdate = routeAction$(
	async (data, requestEvent) => {
		const { event } = await requireAdminEvent(requestEvent);
		// Only notes and articles about this event (an id of another item is ignored).
		const api = data.type === "note" ? notes : articles;
		return { success: await api.delete(data.id, aboutEvent(event.id)) };
	},
	zod$({ type: z.enum(["note", "article"]), id: z.string().min(1) }),
);

export const AdminEventUpdates = component$<{ data: AdminEventUpdatesData }>(
	({ data }) => {
		const deleteUpdate = useDeleteEventUpdate();
		const count = data.updates.length;
		return (
			<div class="space-y-6">
				<Card>
					<h2 class="text-lg font-semibold text-gray-900 mb-1">
						{t("events.admin.updates.updatesAboutThisEvent")}
					</h2>
					<p class="text-sm text-gray-500 mb-4">
						{t("events.admin.updates.notesAndArticlesAppearUnder")}{" "}
						<a href={data.event.url} class="text-blue-600 hover:underline">
							{t("events.admin.updates.itsPage")}
						</a>{" "}
						{t("events.admin.updates.andInTheNews")}
					</p>
					{/* Written on a page of their own, like every note and article. */}
					<div class="flex gap-3">
						<Button href={`${data.newHref}?type=note`}>
							{t("events.admin.updates.writeNote")}
						</Button>
						<Button href={`${data.newHref}?type=article`} variant="secondary">
							{t("events.admin.updates.writeArticle")}
						</Button>
					</div>
				</Card>

				<Card>
					{count === 0 ? (
						<p class="text-sm text-gray-500">
							{t("events.admin.updates.noUpdatesYet")}
						</p>
					) : (
						<ul
							class="divide-y divide-gray-200"
							data-testid="event-admin-updates"
						>
							{data.updates.map((item) => (
								<li
									key={`${item.type}:${item.id}`}
									class="py-3 flex items-start justify-between gap-4"
								>
									<div class="min-w-0">
										<p class="text-sm font-medium text-gray-900">
											{item.title ?? (
												<span class="italic">
													{t("events.admin.updates.note")}
												</span>
											)}
										</p>
										<p class="text-sm text-gray-500 line-clamp-2">
											{item.excerpt}
										</p>
										<p class="text-xs text-gray-400 mt-1">
											{item.authorName} ·{" "}
											{VISIBILITY_LABELS[item.visibility].label}
											{item.publishedAt
												? ` · ${formatDate(item.publishedAt)}`
												: item.reviewStatus === "rejected"
													? t("events.admin.updates.notApproved")
													: t("events.admin.updates.inReview")}
										</p>
										{!item.publishedAt && item.reviewComment && (
											<p class="text-xs text-red-700 mt-1 whitespace-pre-wrap">
												“{item.reviewComment}”
											</p>
										)}
									</div>
									<RowMenu name={item.title ?? item.excerpt.slice(0, 40)}>
										<Form action={deleteUpdate}>
											<input type="hidden" name="type" value={item.type} />
											<input type="hidden" name="id" value={item.id} />
											<ConfirmButton
												question={t("events.admin.updates.confirmDelete")}
												label={t("events.admin.updates.delete")}
												class={ROW_MENU_DANGER}
											>
												{t("events.admin.updates.delete")}
											</ConfirmButton>
										</Form>
									</RowMenu>
								</li>
							))}
						</ul>
					)}
				</Card>
			</div>
		);
	},
);

/** "Write note" / "Write article" about the event: a page of its own, back to Updates after. */
export const AdminEventUpdateNew = component$<{
	data: AdminEventUpdateNewData;
}>(({ data }) => {
	const createNote = useCreateEventNote();
	const createArticle = useCreateEventArticle();
	return (
		<FormCard>
			<h2 class="text-lg font-semibold text-gray-900">
				{data.type === "note"
					? t("events.admin.updates.writeNote")
					: t("events.admin.updates.writeArticle")}
			</h2>
			{data.type === "note" ? (
				<NoteForm
					action={createNote}
					visibilities={data.visibilities}
					submitLabel={t("events.admin.updates.publishNote")}
					cancelHref={data.updatesHref}
				/>
			) : (
				<ArticleForm
					action={createArticle}
					visibilities={data.visibilities}
					submitLabel={t("events.admin.updates.publishArticle")}
					cancelHref={data.updatesHref}
				/>
			)}
		</FormCard>
	);
});
