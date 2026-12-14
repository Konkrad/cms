import { component$, useSignal, useTask$ } from "@qwik.dev/core";
import { Form, Link, routeAction$, z, zod$ } from "@qwik.dev/router";
import {
	ARTICLE_IMAGE_PATH,
	requireModuleAdmin,
	requireWithinScope,
} from "~/core";
import {
	AdminTable,
	Alert,
	Button,
	ConfirmButton,
	FilterRow,
	FormCard,
	FormSection,
	formatDate,
	ImageUploader,
	Input,
	PageHeader,
	ROW_MENU_DANGER,
	RowMenu,
	SearchBar,
	Select,
	TextArea,
	t,
} from "~/core/ui";
import { FORMAT_IDS, type FormatId, type PostStatus } from "../format-ids";
import { formatProblems } from "../formats";
import { marketingService } from "../service";
import type { MarketingData } from "./marketing-data";
import { VIDEO_PATH, VideoUploader } from "./VideoUploader";

/** `website.note` ↔ `website_note`: form field names cannot hold a dot. */
const fieldKey = (format: FormatId) => format.replace(".", "_");

const pieceSchema = {
	id: z.string().uuid().optional(),
	title: z.string().trim().min(1, t("marketing.admin.titleRequired")).max(200),
	body: z.string().max(100_000),
	imageKey: z.string().optional(),
	videoKey: z.string().optional(),
	when: z.enum(["draft", "now", "later"]),
	publishAt: z.string().optional(),
	formats: z.array(z.enum(FORMAT_IDS)).optional(),
	texts: z.record(z.string(), z.string()).optional(),
};

/** Creates or changes a piece; checks every ticked format against what it needs. */
export const useSavePiece = routeAction$(async (data, event) => {
	const { user, scope, adminBase } = await requireModuleAdmin(event, {
		module: "marketing",
	});
	if (data.id)
		await requireWithinScope(
			event,
			scope,
			await marketingService.getById(data.id),
		);
	const imageKey = data.imageKey || null;
	const videoKey = data.videoKey || null;
	// Keys come from the browser: only our own public upload folders.
	if (
		(imageKey && !safeKey(imageKey, `${ARTICLE_IMAGE_PATH}/`)) ||
		(videoKey && !safeKey(videoKey, `${VIDEO_PATH}/`))
	)
		return event.fail(400, { problems: [t("marketing.admin.badMedia")] });

	let publishAt: string | null = null;
	if (data.when === "now") publishAt = new Date().toISOString();
	if (data.when === "later") {
		const at = data.publishAt ? new Date(data.publishAt) : null;
		if (!at || Number.isNaN(at.getTime()))
			return event.fail(400, { problems: [t("marketing.admin.timeRequired")] });
		publishAt = at.toISOString();
	}

	const formats: Partial<Record<FormatId, string | null>> = {};
	const problems: string[] = [];
	for (const format of data.formats ?? []) {
		const own = data.texts?.[fieldKey(format)]?.trim() || null;
		formats[format] = own;
		problems.push(
			...formatProblems(format, {
				title: data.title,
				text: own ?? data.body,
				imageKey,
				videoKey,
			}),
		);
	}
	if (problems.length > 0) return event.fail(400, { problems });

	await marketingService.save(
		{
			scopeId: scope.id,
			title: data.title,
			body: data.body,
			imageKey,
			videoKey,
			publishAt,
			formats,
		},
		user.id,
		data.id,
	);
	// A new piece stays on this page (its loader runs again); an edit leaves `?edit=`.
	if (data.id) throw event.redirect(303, `${adminBase}/marketing`);
	return { saved: true };
}, zod$(pieceSchema));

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

function safeKey(key: string, prefix: string): boolean {
	return (
		key.startsWith(prefix) &&
		!key.includes("..") &&
		/^[A-Za-z0-9._/-]+$/.test(key)
	);
}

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

/** Draft, now or a set time; its own component, so choosing does not redraw the form. */
const WhenFields = component$<{ publishAt: string | null }>(({ publishAt }) => {
	const when = useSignal<"draft" | "now" | "later">(
		publishAt ? "later" : "draft",
	);
	return (
		<FormSection title={t("marketing.admin.when")}>
			<Select
				name="when"
				label={t("marketing.admin.whenLabel")}
				onChange$={(e) => {
					when.value = (e.target as HTMLSelectElement)
						.value as typeof when.value;
				}}
			>
				<option value="draft" selected={when.value === "draft"}>
					{t("marketing.admin.whenDraft")}
				</option>
				<option value="now" selected={when.value === "now"}>
					{t("marketing.admin.whenNow")}
				</option>
				<option value="later" selected={when.value === "later"}>
					{t("marketing.admin.whenLater")}
				</option>
			</Select>
			{when.value === "later" && (
				<Input
					type="datetime-local"
					name="publishAt"
					label={t("marketing.admin.publishAt")}
					value={publishAt?.slice(0, 16) ?? ""}
					required
				/>
			)}
		</FormSection>
	);
});

export const AdminMarketing = component$<{ data: MarketingData }>(
	({ data }) => {
		const save = useSavePiece();
		const remove = useDeletePiece();
		const retry = useRetryPost();
		const editing = data.editing;
		const problems = save.value?.failed
			? (save.value.problems ??
				Object.values(save.value.fieldErrors ?? {}).flat())
			: [];
		const formOpen = useSignal(!!editing || problems.length > 0);
		// Saved: close the form (opening it again starts empty). Edit: open it.
		useTask$(({ track }) => {
			if (track(() => save.value?.saved)) formOpen.value = false;
		});
		useTask$(({ track }) => {
			if (track(() => data.editing?.id)) formOpen.value = true;
		});

		return (
			<div class="space-y-6">
				<PageHeader
					title={t("marketing.admin.title")}
					intro={t("marketing.admin.intro")}
				/>

				{!formOpen.value && (
					<Button
						type="button"
						onClick$={() => {
							formOpen.value = true;
						}}
					>
						{t("marketing.admin.newPiece")}
					</Button>
				)}
				{formOpen.value && (
					<FormCard>
						<h2 class="text-lg font-semibold">
							{editing
								? t("marketing.admin.editPiece")
								: t("marketing.admin.newPiece")}
						</h2>
						<Form action={save} class="space-y-5">
							{editing && <input type="hidden" name="id" value={editing.id} />}
							{problems.length > 0 && (
								<Alert variant="error">
									<ul class="list-disc pl-5">
										{problems.map((p) => (
											<li key={p}>{p}</li>
										))}
									</ul>
								</Alert>
							)}
							<FormSection title={t("marketing.admin.content")}>
								<Input
									name="title"
									label={t("marketing.admin.pieceTitle")}
									required
									value={editing?.title ?? ""}
								/>
								<TextArea
									name="body"
									label={t("marketing.admin.text")}
									rows={6}
									value={editing?.body ?? ""}
								/>
								<div class="grid gap-4 md:grid-cols-2">
									<div>
										<span class="mb-2 block text-sm font-medium text-gray-700">
											{t("marketing.admin.picture")}
										</span>
										<ImageUploader
											path={data.imagePath}
											name="imageKey"
											autoUpload
											removable
											currentValue={editing?.imageKey ?? undefined}
											currentUrl={editing?.imageUrl ?? undefined}
										/>
									</div>
									<div>
										<span class="mb-2 block text-sm font-medium text-gray-700">
											{t("marketing.admin.video")}
										</span>
										<VideoUploader
											name="videoKey"
											currentKey={editing?.videoKey ?? null}
											currentUrl={editing?.videoUrl ?? null}
										/>
									</div>
								</div>
							</FormSection>

							<FormSection
								title={t("marketing.admin.formats")}
								intro={
									data.connected
										? t("marketing.admin.formatsIntro")
										: t("marketing.admin.notConnected")
								}
							>
								<ul class="space-y-3">
									{data.formats.map((f) => (
										<li key={f.id} data-testid={`format-${f.id}`}>
											<label class="flex items-start gap-3">
												<input
													type="checkbox"
													name="formats[]"
													value={f.id}
													checked={f.checked}
													disabled={!f.available || f.locked}
													class="mt-1"
												/>
												{/* A format already out stays ticked (disabled boxes are not sent). */}
												{f.locked && (
													<input type="hidden" name="formats[]" value={f.id} />
												)}
												<span>
													<span class="font-medium">{f.label}</span>
													<span class="block text-sm text-gray-500">
														{f.hint}
													</span>
												</span>
											</label>
											{f.available && !f.locked && (
												<details class="ml-7 mt-1" open={!!f.text}>
													<summary class="cursor-pointer text-sm text-gray-600">
														{t("marketing.admin.ownText")}
													</summary>
													<TextArea
														name={`texts.${fieldKey(f.id)}`}
														rows={3}
														value={f.text}
														aria-label={t("marketing.admin.ownTextFor", {
															format: f.label,
														})}
													/>
												</details>
											)}
										</li>
									))}
								</ul>
							</FormSection>

							<WhenFields publishAt={editing?.publishAt ?? null} />

							<div class="flex items-center gap-4">
								<Button type="submit">{t("marketing.admin.save")}</Button>
								<Link
									href={data.base}
									class="text-gray-600 hover:text-gray-900"
								>
									{t("marketing.admin.cancel")}
								</Link>
							</div>
						</Form>
					</FormCard>
				)}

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
