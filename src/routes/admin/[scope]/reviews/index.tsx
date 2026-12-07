import { component$ } from "@qwik.dev/core";
import { Form, routeAction$, routeLoader$, z, zod$ } from "@qwik.dev/router";
import { AdminTable } from "~/components/ui/AdminTable";
import { FilterRow, PageHeader, ViewSelect } from "~/core/admin/Frame/Frame";
import { formatDate, t } from "~/core/i18n";
import {
	decideReview,
	ReviewAccessError,
	ReviewError,
	reviewQueue,
} from "~/core/reviews/reviews";
import { reviewsService } from "~/core/reviews/reviews.service";
import {
	REVIEW_ACCESS,
	requireScopeRole,
	requireWithinScope,
} from "~/core/scopes/access";
import { scopesService } from "~/core/scopes/scopes.service";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";

/**
 * The review queue of a scope (spec 4.9): items in review in the scope's subtree that the
 * viewer may decide by the item type's rule (content: coordinators and admins above the item's
 * scope; jobs, election applications, qualification claims: managers of the item's scope or
 * above; root admins always; never the submitter). Filters (kind, chapter) are kept in the
 * address.
 */
export const useReviewQueue = routeLoader$(async (event) => {
	const { user, scope } = await requireScopeRole(event, REVIEW_ACCESS);
	const { pending } = await reviewQueue(user, scope);
	const below = await scopesService.getDescendants(scope.id);
	const names = new Map([scope, ...below].map((s) => [s.id, s.name] as const));
	const params = event.url.searchParams;
	const kind = params.get("kind") ?? "";
	const chapter = params.get("chapter") ?? "";
	const items = pending
		.filter((i) => !kind || i.kind === kind)
		.filter((i) => !chapter || i.scopeId === chapter)
		.map((i) => ({ ...i, chapterName: names.get(i.scopeId) ?? "" }));
	return assertNoPrivateFields({
		kind,
		chapter,
		items,
		// The filters offer what occurs in the list.
		kinds: [...new Set(pending.map((i) => i.kind))].sort(),
		chapters: below.length
			? [...new Set(pending.map((i) => i.scopeId))]
					.map((id) => ({ id, name: names.get(id) ?? "" }))
					.sort((a, b) => a.name.localeCompare(b.name))
			: null,
		path: event.url.pathname,
	});
});

/** Approves, or rejects with a comment, one submission of this scope's subtree. */
export const useDecideReview = routeAction$(
	async (data, event) => {
		const { user, scope } = await requireScopeRole(event, REVIEW_ACCESS);
		await requireWithinScope(
			event,
			scope,
			await reviewsService.getById(data.reviewId),
		);
		try {
			await decideReview(user, data.reviewId, {
				approve: data.decision === "approve",
				comment: data.comment,
			});
		} catch (error) {
			if (error instanceof ReviewError || error instanceof ReviewAccessError)
				return event.fail(400, { message: error.message });
			throw error;
		}
		return { success: true, decision: data.decision };
	},
	zod$({
		reviewId: z.string().min(1),
		decision: z.enum(["approve", "reject"]),
		comment: z.string().trim().max(2000).optional(),
	}),
);

const th =
	"px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500";
const td = "px-4 py-3 align-top text-sm";

type Queue = ReturnType<typeof useReviewQueue>["value"];

/** An address of this page with one filter changed (the others kept). */
function hrefWith(
	q: Queue,
	change: Partial<Record<"kind" | "chapter", string>>,
) {
	const next = { kind: q.kind, chapter: q.chapter, ...change };
	const params = new URLSearchParams();
	if (next.kind) params.set("kind", next.kind);
	if (next.chapter) params.set("chapter", next.chapter);
	const query = params.toString();
	return query ? `${q.path}?${query}` : q.path;
}

/** Title; the answers sent with it open underneath. */
const ItemTitle = component$<{ item: Queue["items"][number] }>(({ item }) =>
	item.answers.length > 0 ? (
		<details>
			<summary class="cursor-pointer font-medium text-blue-700 hover:underline">
				{item.title}
			</summary>
			<dl class="mt-2 grid gap-2">
				{item.answers.map((a) => (
					<div key={a.question}>
						<dt class="font-medium text-gray-700">{a.question}</dt>
						<dd class="whitespace-pre-wrap text-gray-600">{a.answer}</dd>
					</div>
				))}
			</dl>
			{item.url && (
				<a
					href={item.url}
					target="_blank"
					class="mt-2 inline-block text-blue-700 hover:underline"
				>
					{t("admin.reviews.viewOnSite")}
				</a>
			)}
		</details>
	) : item.url ? (
		<a
			href={item.url}
			target="_blank"
			class="font-medium text-blue-700 hover:underline"
		>
			{item.title}
		</a>
	) : (
		<span class="font-medium">{item.title}</span>
	),
);

/**
 * The one place where submissions are decided: a filter row (kind, chapter) and one table; the
 * title opens the answers, the name the submitter's profile; Approve decides at once, Reject asks
 * why first (the submitter reads it).
 */
export default component$(() => {
	const queue = useReviewQueue();
	const decide = useDecideReview();
	const q = queue.value;
	const showChapter = q.chapters !== null;

	return (
		<div>
			<PageHeader
				title={t("admin.reviews.reviews")}
				intro={t("admin.reviews.intro")}
			/>
			<FilterRow>
				{q.kinds.length > 1 && (
					<ViewSelect
						label={t("admin.reviews.kind")}
						testId="review-kind"
						current={hrefWith(q, {})}
						options={[
							{
								href: hrefWith(q, { kind: "" }),
								label: t("admin.reviews.allKinds"),
							},
							...q.kinds.map((k) => ({
								href: hrefWith(q, { kind: k }),
								label: k,
							})),
						]}
					/>
				)}
				{q.chapters && q.chapters.length > 1 && (
					<ViewSelect
						label={t("admin.reviews.chapter")}
						testId="review-chapter"
						current={hrefWith(q, {})}
						options={[
							{
								href: hrefWith(q, { chapter: "" }),
								label: t("admin.reviews.allChapters"),
							},
							...q.chapters.map((c) => ({
								href: hrefWith(q, { chapter: c.id }),
								label: c.name,
							})),
						]}
					/>
				)}
			</FilterRow>
			{decide.value?.failed && (
				<p class="mb-4 text-sm text-red-700" role="alert">
					{decide.value.message}
				</p>
			)}

			{q.items.length === 0 ? (
				<div
					class="rounded-lg bg-white px-5 py-8 text-center text-sm text-gray-400 shadow-sm"
					data-testid="review-queue"
				>
					{t("admin.reviews.nothingToReview")}
				</div>
			) : (
				<AdminTable>
					<thead class="bg-gray-50">
						<tr>
							<th class={th}>{t("admin.reviews.kind")}</th>
							<th class={th}>{t("admin.reviews.title")}</th>
							<th class={th}>{t("admin.reviews.from")}</th>
							{showChapter && <th class={th}>{t("admin.reviews.chapter")}</th>}
							<th class={th}>{t("admin.reviews.sent")}</th>
							<th class={th}>
								<span class="sr-only">{t("admin.reviews.decision")}</span>
							</th>
						</tr>
					</thead>
					<tbody
						class="divide-y divide-gray-200 bg-white"
						data-testid="review-queue"
					>
						{q.items.map((item) => (
							<tr
								key={item.reviewId}
								data-review-id={item.reviewId}
								data-ref={item.ref}
							>
								<td class={`${td} text-gray-600`}>{item.kind}</td>
								<td class={td}>
									<ItemTitle item={item} />
								</td>
								<td class={td}>
									<a
										href={item.submitterUrl}
										target="_blank"
										class="text-blue-700 hover:underline"
										data-testid="review-submitter"
									>
										{item.submitterName}
									</a>
								</td>
								{showChapter && <td class={td}>{item.chapterName}</td>}
								<td class={`${td} whitespace-nowrap text-gray-500`}>
									{formatDate(item.submittedAt, "dateTime")}
								</td>
								<td class={`${td} text-right`}>
									<div class="flex flex-wrap items-start justify-end gap-2">
										<details class="group">
											<summary
												class="cursor-pointer list-none rounded-lg border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 group-open:hidden"
												data-testid="reject-open"
											>
												{t("admin.reviews.reject")}
											</summary>
											<Form
												action={decide}
												class="flex w-72 flex-col gap-2 text-left"
											>
												<input
													type="hidden"
													name="reviewId"
													value={item.reviewId}
												/>
												<label class="text-sm text-gray-700">
													{t("admin.reviews.whyReject")}
													<textarea
														name="comment"
														rows={3}
														required
														class="mt-1 w-full rounded-sm border border-gray-300 px-2 py-1"
													/>
												</label>
												<button
													type="submit"
													name="decision"
													value="reject"
													class="self-end rounded-lg bg-red-700 px-3 py-1.5 font-medium text-white"
												>
													{t("admin.reviews.sendRejection")}
												</button>
											</Form>
										</details>
										<Form action={decide}>
											<input
												type="hidden"
												name="reviewId"
												value={item.reviewId}
											/>
											<button
												type="submit"
												name="decision"
												value="approve"
												class="rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700"
											>
												{t("admin.reviews.approve")}
											</button>
										</Form>
									</div>
								</td>
							</tr>
						))}
					</tbody>
				</AdminTable>
			)}
		</div>
	);
});
