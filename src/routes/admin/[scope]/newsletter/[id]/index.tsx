import { $, component$, useSignal, useTask$ } from "@qwik.dev/core";
import {
	type DocumentHead,
	Form,
	routeAction$,
	routeLoader$,
	z,
	zod$,
} from "@qwik.dev/router";
import { ComponentsSidebar } from "~/core/content/builder/ComponentsSidebar";
import { PropertiesPanel } from "~/core/content/builder/PropertiesPanel";
import type { BlockData, BlockDefinition } from "~/core/content/schema/shared";
import { formatDate, t } from "~/core/i18n";
import { requireNewsletterAdmin } from "~/core/newsletter/access";
import { newsletterBlockDefinitions } from "~/core/newsletter/blocks";
import {
	newsletterStatusBadge,
	newsletterStatusLabel,
} from "~/core/newsletter/labels";
import {
	isEditable,
	NewsletterStateError,
	newsletterService,
} from "~/core/newsletter/newsletter.service";
import { adminUrl } from "~/core/router/scope-path";
import { assertNoPrivateFields } from "~/core/shared/no-private-fields";
import { Alert, Badge, Button, ConfirmButton, Input } from "~/core/ui";

const contentSchema = z
	.string()
	.max(500_000)
	.transform((value, ctx) => {
		try {
			const parsed = JSON.parse(value);
			if (Array.isArray(parsed)) return parsed as BlockData[];
		} catch {
			// reported below
		}
		ctx.addIssue({ code: "custom", message: "Invalid content" });
		return z.NEVER;
	});

const issueInput = {
	subject: z.string().trim().min(1).max(200),
	preheader: z.string().trim().max(200).default(""),
	content: contentSchema,
};

export const useNewsletterIssue = routeLoader$(async (event) => {
	const { scope } = await requireNewsletterAdmin(event);
	const issue = await newsletterService.get(event.params.id);
	if (!issue) throw event.error(404, "Not found");
	const [subscribers, enabled, previewHtml] = await Promise.all([
		newsletterService.subscriberCount(),
		newsletterService.enabled(),
		newsletterService.preview(issue),
	]);
	return assertNoPrivateFields({
		base: `${adminUrl(scope.path)}/newsletter`,
		issue: {
			id: issue.id,
			subject: issue.subject,
			preheader: issue.preheader,
			content: issue.content,
			status: issue.status,
			error: issue.status === "failed" ? issue.error : null,
			editable: isEditable(issue),
			sentAt: issue.sentAt,
		},
		definitions: newsletterBlockDefinitions(),
		subscribers,
		enabled,
		previewHtml,
	});
});

export const useSaveNewsletter = routeAction$(async (data, event) => {
	await requireNewsletterAdmin(event);
	try {
		await newsletterService.update(event.params.id, data);
	} catch (error) {
		if (error instanceof NewsletterStateError)
			return event.fail(400, { message: t("admin.newsletter.alreadySent") });
		throw error;
	}
	return { success: true };
}, zod$(issueInput));

/** The email as it will look, from the builder's unsaved state (nothing is stored). */
export const usePreviewNewsletter = routeAction$(async (data, event) => {
	await requireNewsletterAdmin(event);
	return { html: await newsletterService.preview(data) };
}, zod$(issueInput));

/** "Send": queues the saved issue; the newsletter schedule hands it to the platform. */
export const useSendNewsletter = routeAction$(async (_, event) => {
	const { scope } = await requireNewsletterAdmin(event);
	try {
		await newsletterService.queue(event.params.id);
	} catch (error) {
		if (error instanceof NewsletterStateError)
			return event.fail(400, { message: error.message });
		throw error;
	}
	throw event.redirect(303, `${adminUrl(scope.path)}/newsletter`);
});

const reorder = (list: BlockData[]) =>
	list.map((b, order) => ({ ...b, order }));

const newBlockId = () =>
	`block-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

/**
 * The newsletter builder (a workspace like the page builder): blocks to add (left), the
 * issue's blocks in order and the email as subscribers get it (middle), the selected block's
 * settings (right). Sent issues open read-only.
 */
export default component$(() => {
	const data = useNewsletterIssue();
	const save = useSaveNewsletter();
	const preview = usePreviewNewsletter();
	const send = useSendNewsletter();
	const { issue } = data.value;
	const readOnly = !issue.editable;

	const definitionsMap: Record<string, BlockDefinition> = {};
	for (const def of data.value.definitions) {
		definitionsMap[def.componentType] = def;
	}

	const blocks = useSignal<BlockData[]>(issue.content);
	const subject = useSignal(issue.subject);
	const preheader = useSignal(issue.preheader);
	const selectedId = useSignal<string | null>(null);
	const unsaved = useSignal(false);
	const previewHtml = useSignal(data.value.previewHtml);
	const uploadTrigger = useSignal(false);
	const settledUploads = useSignal(0);
	const changes = useSignal(0);

	const changed = $(() => {
		unsaved.value = true;
		changes.value++;
	});

	const formOf = $(() => {
		const form = new FormData();
		form.append("subject", subject.value);
		form.append("preheader", preheader.value);
		form.append("content", JSON.stringify(blocks.value));
		return form;
	});

	// Live preview: re-rendered on the server a moment after the last change.
	useTask$(({ track, cleanup }) => {
		const n = track(() => changes.value);
		if (n === 0) return;
		const timer = setTimeout(async () => {
			const result = await preview.submit(await formOf());
			const html = (result.value as { html?: string } | undefined)?.html;
			if (html) previewHtml.value = html;
		}, 400);
		cleanup(() => clearTimeout(timer));
	});

	const addBlock = $((componentType: string) => {
		const def = definitionsMap[componentType];
		if (!def || readOnly) return;
		const block: BlockData = {
			id: newBlockId(),
			componentType,
			order: blocks.value.length,
			data: { ...def.defaultData },
		};
		blocks.value = [...blocks.value, block];
		selectedId.value = block.id;
		changed();
	});

	const move = $((id: string, by: -1 | 1) => {
		const list = [...blocks.value];
		const i = list.findIndex((b) => b.id === id);
		const j = i + by;
		if (i < 0 || j < 0 || j >= list.length) return;
		[list[i], list[j]] = [list[j], list[i]];
		blocks.value = reorder(list);
		changed();
	});

	const duplicate = $((id: string) => {
		const i = blocks.value.findIndex((b) => b.id === id);
		if (i < 0) return;
		const list = [...blocks.value];
		list.splice(i + 1, 0, {
			...list[i],
			id: newBlockId(),
			data: { ...list[i].data },
		});
		blocks.value = reorder(list);
		changed();
	});

	const remove = $((id: string) => {
		blocks.value = reorder(blocks.value.filter((b) => b.id !== id));
		if (selectedId.value === id) selectedId.value = null;
		changed();
	});

	const updateData = $((id: string, newData: Record<string, unknown>) => {
		blocks.value = blocks.value.map((b) =>
			b.id === id ? { ...b, data: newData } : b,
		);
		changed();
	});

	const onUploadSettled = $(() => {
		settledUploads.value += 1;
	});

	// Images are uploaded when saving (the properties panel holds the chosen file until then).
	const handleSave = $(async () => {
		settledUploads.value = 0;
		await new Promise<void>((resolve) => {
			const check = () => {
				if (settledUploads.value >= 1) return resolve();
				setTimeout(check, 25);
			};
			uploadTrigger.value = true;
			check();
		});
		uploadTrigger.value = false;
		await new Promise((r) => setTimeout(r, 50));
		const result = await save.submit(await formOf());
		if ((result.value as { success?: boolean } | undefined)?.success) {
			unsaved.value = false;
		}
	});

	const selected = blocks.value.find((b) => b.id === selectedId.value);

	return (
		<div class="fixed inset-0 z-40 flex flex-col bg-gray-50">
			<div class="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3">
				<div class="flex min-w-0 items-center gap-4">
					<a href={data.value.base} class="text-gray-600 hover:text-gray-900">
						{t("admin.newsletter.backToList")}
					</a>
					<div class="h-6 border-l border-gray-300" />
					<h1 class="truncate text-lg font-semibold text-gray-900">
						{subject.value}
					</h1>
					<Badge variant={newsletterStatusBadge[issue.status]}>
						{newsletterStatusLabel(issue.status)}
					</Badge>
					{issue.sentAt && (
						<span class="text-sm text-gray-500">
							{formatDate(issue.sentAt)}
						</span>
					)}
					{unsaved.value && (
						<span class="text-sm font-medium text-orange-600">
							{t("admin.newsletter.unsaved")}
						</span>
					)}
				</div>
				{!readOnly && (
					<div class="flex items-center gap-3">
						{save.value?.success && !unsaved.value && (
							<span class="text-sm text-green-600">
								{t("admin.newsletter.saved")}
							</span>
						)}
						<Button
							variant="secondary"
							onClick$={handleSave}
							disabled={save.isRunning || !unsaved.value}
							data-testid="newsletter-save"
						>
							{save.isRunning
								? t("admin.newsletter.saving")
								: t("admin.newsletter.save")}
						</Button>
						{!unsaved.value && data.value.enabled && (
							<Form action={send}>
								<ConfirmButton
									question={t("admin.newsletter.confirmSend", {
										count: data.value.subscribers,
									})}
									details={t("admin.newsletter.confirmSendDetails")}
									label={t("admin.newsletter.send")}
									tone="primary"
									variant="primary"
									data-testid="newsletter-send"
								>
									{t("admin.newsletter.send")}
								</ConfirmButton>
							</Form>
						)}
					</div>
				)}
			</div>

			{(send.value?.failed || save.value?.failed || issue.error) && (
				<div class="px-4 pt-3">
					<Alert variant="error">
						{send.value?.message ?? save.value?.message ?? issue.error}
					</Alert>
				</div>
			)}
			{!data.value.enabled && !readOnly && (
				<div class="px-4 pt-3">
					<Alert variant="warning">{t("admin.newsletter.notConfigured")}</Alert>
				</div>
			)}
			{unsaved.value && !readOnly && (
				<p class="px-4 pt-2 text-xs text-gray-500">
					{t("admin.newsletter.saveFirst")}
				</p>
			)}

			<div class="flex flex-1 overflow-hidden">
				{!readOnly && (
					<ComponentsSidebar
						definitions={data.value.definitions}
						onAddBlock={addBlock}
					/>
				)}

				<div class="flex flex-1 gap-4 overflow-hidden p-4">
					<div class="w-72 shrink-0 space-y-4 overflow-y-auto">
						{!readOnly && (
							<div class="space-y-3 rounded-lg bg-white p-4 shadow-sm">
								<Input
									label={t("admin.newsletter.subject")}
									value={subject.value}
									maxLength={200}
									data-testid="newsletter-subject"
									onInput$={(_, el) => {
										subject.value = el.value;
										changed();
									}}
								/>
								<Input
									label={t("admin.newsletter.preheader")}
									value={preheader.value}
									maxLength={200}
									onInput$={(_, el) => {
										preheader.value = el.value;
										changed();
									}}
								/>
							</div>
						)}
						<ol class="space-y-2" data-testid="newsletter-blocks">
							{blocks.value.length === 0 && (
								<li class="rounded-lg border-2 border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">
									{t("admin.newsletter.noBlocks")}
								</li>
							)}
							{blocks.value.map((block, index) => {
								const def = definitionsMap[block.componentType];
								const isSelected = block.id === selectedId.value;
								const summary =
									typeof block.data.text === "string"
										? block.data.text
										: typeof block.data.label === "string"
											? block.data.label
											: "";
								return (
									<li
										key={block.id}
										class={`rounded-lg border bg-white p-3 shadow-sm ${
											isSelected
												? "border-blue-500 ring-2 ring-blue-200"
												: "border-gray-200"
										}`}
										data-block-type={block.componentType}
									>
										<button
											type="button"
											class="flex w-full items-center gap-2 text-left"
											onClick$={() => {
												selectedId.value = block.id;
											}}
										>
											<span>{def?.icon}</span>
											<span class="text-sm font-medium text-gray-900">
												{def?.name ?? block.componentType}
											</span>
										</button>
										{summary && (
											<p class="mt-1 truncate text-xs text-gray-500">
												{summary}
											</p>
										)}
										{!readOnly && (
											<div class="mt-2 flex gap-3 text-xs">
												<button
													type="button"
													class="text-gray-600 hover:text-gray-900 disabled:opacity-40"
													disabled={index === 0}
													aria-label={t("admin.newsletter.moveUp")}
													onClick$={() => move(block.id, -1)}
												>
													↑
												</button>
												<button
													type="button"
													class="text-gray-600 hover:text-gray-900 disabled:opacity-40"
													disabled={index === blocks.value.length - 1}
													aria-label={t("admin.newsletter.moveDown")}
													onClick$={() => move(block.id, 1)}
												>
													↓
												</button>
												<button
													type="button"
													class="text-gray-600 hover:text-gray-900"
													onClick$={() => duplicate(block.id)}
												>
													{t("admin.newsletter.duplicateBlock")}
												</button>
												<button
													type="button"
													class="text-red-600 hover:text-red-800"
													onClick$={() => remove(block.id)}
												>
													{t("admin.newsletter.removeBlock")}
												</button>
											</div>
										)}
									</li>
								);
							})}
						</ol>
					</div>
					<div class="flex flex-1 flex-col overflow-hidden rounded-lg bg-white shadow-sm">
						<p class="border-b border-gray-100 px-4 py-2 text-xs text-gray-500">
							{t("admin.newsletter.previewHint")}
						</p>
						<iframe
							title={t("admin.newsletter.preview")}
							class="w-full flex-1"
							sandbox=""
							srcdoc={previewHtml.value}
							data-testid="newsletter-preview"
						/>
					</div>
				</div>

				{!readOnly && (
					<PropertiesPanel
						selectedBlock={selected}
						definition={
							selected ? definitionsMap[selected.componentType] : undefined
						}
						onUpdateData={updateData}
						triggerSignal={uploadTrigger}
						onSettled$={onUploadSettled}
					/>
				)}
			</div>
		</div>
	);
});

export const head: DocumentHead = { title: t("admin.newsletter.title") };
