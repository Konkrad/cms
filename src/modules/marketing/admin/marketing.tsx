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
import {
	CHANNEL_IDS,
	type ChannelId,
	FORMAT_IDS,
	type FormatId,
	type PostStatus,
} from "../format-ids";
import { formatRule, pieceProblems } from "../formats";
import { marketingService } from "../service";
import type { MarketingData } from "./marketing-data";
import { VIDEO_PATH, VideoUploader } from "./VideoUploader";

const pieceSchema = {
	id: z.string().uuid().optional(),
	format: z.enum(FORMAT_IDS),
	title: z.string().trim().min(1, t("marketing.admin.titleRequired")).max(200),
	body: z.string().max(100_000).optional(),
	imageKey: z.string().optional(),
	videoKey: z.string().optional(),
	when: z.enum(["draft", "now", "later"]),
	publishAt: z.string().optional(),
	channels: z.array(z.enum(CHANNEL_IDS)).optional(),
	texts: z.record(z.string(), z.string()).optional(),
};

const LOCKED: PostStatus[] = ["sending", "published", "in_review"];

/** Creates or changes a piece; checks it against its format and every ticked channel. */
export const useSavePiece = routeAction$(async (data, event) => {
	const { user, scope, adminBase } = await requireModuleAdmin(event, {
		module: "marketing",
	});
	const before = data.id ? await marketingService.getById(data.id) : undefined;
	if (data.id) await requireWithinScope(event, scope, before);
	// Once something is out, the piece keeps its format.
	const format =
		before?.posts.some((p) => LOCKED.includes(p.status)) === true
			? before.format
			: data.format;
	const needs = formatRule(format).needs;
	// Only what the format uses; keys come from the browser: only our own upload folders.
	const imageKey = (needs.picture !== "none" && data.imageKey) || null;
	const videoKey = (needs.video !== "none" && data.videoKey) || null;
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

	const channels: Partial<Record<ChannelId, string | null>> = {};
	for (const channel of data.channels ?? [])
		channels[channel] = data.texts?.[channel]?.trim() || null;
	const piece = {
		format,
		title: data.title,
		body: needs.text === "none" ? "" : (data.body ?? ""),
		imageKey,
		videoKey,
		channels,
	};
	const problems = pieceProblems(piece);
	if (problems.length > 0) return event.fail(400, { problems });

	await marketingService.save(
		{ scopeId: scope.id, publishAt, ...piece },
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

/**
 * The format first, then what it needs and the channels that take it. Its own component, so
 * choosing a format redraws only this part. Fields the format does not use are hidden, not
 * removed (their values come back when switching back; the server ignores them).
 */
const PieceFields = component$<{ data: MarketingData }>(({ data }) => {
	const editing = data.editing;
	const format = useSignal<FormatId>(editing?.format ?? "short-video");
	const rule =
		data.formats.find((f) => f.id === format.value) ?? data.formats[0];
	const needs = rule.needs;

	return (
		<>
			<FormSection title={t("marketing.admin.format")}>
				<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup">
					{data.formats.map((f) => (
						<label
							key={f.id}
							data-testid={`format-${f.id}`}
							class={[
								"flex cursor-pointer gap-3 rounded-lg border p-3",
								format.value === f.id
									? "border-primary bg-primary/5"
									: "border-gray-200 hover:border-gray-300",
							]}
						>
							<input
								type="radio"
								name="format"
								value={f.id}
								checked={format.value === f.id}
								disabled={editing?.formatLocked && editing.format !== f.id}
								class="mt-1"
								onChange$={() => {
									format.value = f.id;
								}}
							/>
							<span>
								<span class="font-medium">{f.label}</span>
								<span class="block text-sm text-gray-500">{f.hint}</span>
							</span>
						</label>
					))}
				</div>
			</FormSection>

			<FormSection title={t("marketing.admin.content")}>
				<Input
					name="title"
					label={
						needs.title
							? t("marketing.admin.pieceTitle")
							: t("marketing.admin.internalTitle")
					}
					required
					value={editing?.title ?? ""}
				/>
				<div class={needs.text === "none" ? "hidden" : ""}>
					<TextArea
						name="body"
						label={
							needs.text === "required"
								? t("marketing.admin.text")
								: t("marketing.admin.caption")
						}
						rows={6}
						value={editing?.body ?? ""}
					/>
				</div>
				<div class="grid gap-4 md:grid-cols-2">
					<div class={needs.picture === "none" ? "hidden" : ""}>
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
					<div class={needs.video === "none" ? "hidden" : ""}>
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
				title={t("marketing.admin.channels")}
				intro={
					data.connected
						? t("marketing.admin.channelsIntro")
						: t("marketing.admin.notConnected")
				}
			>
				<ul class="space-y-3">
					{rule.channels.map((c) => (
						<li key={`${rule.id}-${c.id}`} data-testid={`channel-${c.id}`}>
							<label class="flex items-start gap-3">
								<input
									type="checkbox"
									name="channels[]"
									value={c.id}
									checked={c.checked}
									disabled={!c.available || c.locked}
									class="mt-1"
								/>
								{/* A channel already out stays ticked (disabled boxes are not sent). */}
								{c.locked && (
									<input type="hidden" name="channels[]" value={c.id} />
								)}
								<span>
									<span class="font-medium">{c.label}</span>
									<span class="block text-sm text-gray-500">{c.as}</span>
								</span>
							</label>
							{c.available && !c.locked && c.maxText > 0 && (
								<details class="ml-7 mt-1" open={!!c.text}>
									<summary class="cursor-pointer text-sm text-gray-600">
										{t("marketing.admin.ownText")}
									</summary>
									<TextArea
										name={`texts.${c.id}`}
										rows={3}
										value={c.text}
										aria-label={t("marketing.admin.ownTextFor", {
											channel: c.label,
										})}
									/>
								</details>
							)}
						</li>
					))}
				</ul>
			</FormSection>
		</>
	);
});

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
							<PieceFields data={data} />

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
