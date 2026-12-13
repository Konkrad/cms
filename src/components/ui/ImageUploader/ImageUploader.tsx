import {
	$,
	component$,
	type NoSerialize,
	noSerialize,
	type QRL,
	type Signal,
	useSignal,
	useStyles$,
	useVisibleTask$,
} from "@qwik.dev/core";
import { useLocation } from "@qwik.dev/router";
import Uppy from "@uppy/core";
import coreStyles from "@uppy/core/css/style.css?inline";
import Dashboard from "@uppy/dashboard";
import dashboardStyles from "@uppy/dashboard/css/style.css?inline";
import ImageEditor from "@uppy/image-editor";
import imageEditorStyles from "@uppy/image-editor/css/style.css?inline";
import XHRUpload from "@uppy/xhr-upload";
import { t } from "~/core/i18n";

const uploaderOverrides = `
  .uppy-DashboardContent-title { display: none; }
`;

interface UploadedFileResponse {
	url?: string;
	filePath?: string;
	thumbnailPath?: string;
}

interface ImageUploaderProps {
	/**
	 * Storage path prefix in S3 (e.g. 'public/events', 'public/articles'): a core prefix or one a
	 * module declares in its manifest `uploads`. On admin pages the URL's `[scope]` is sent along.
	 */
	path: string;
	/** Processing pipeline — determines resize logic on the backend. Defaults to 'standard'. */
	pipeline?: "standard" | "gallery" | "thumbnail" | "profile-picture" | "svg";
	/** Set to true to trigger the upload (e.g. on form submit). Required unless autoUpload is true. */
	triggerSignal?: Signal<boolean>;
	/** When true, shows the Uppy upload button and uploads immediately. No triggerSignal needed. */
	autoUpload?: boolean;
	/** Called when upload finishes (success or failure) or when there are no files to upload. Used with triggerSignal. */
	onSettled$?: QRL<() => void>;
	/** When true, opens a crop editor for selected images before upload. */
	crop?: boolean;
	/** Fixed crop ratio expressed as width/height, e.g. "3/4" for portrait. */
	cropAspectRatio?: string;
	/** Called immediately when a file is selected, with its blob URL for preview. */
	onFileSelected$?: QRL<(blobUrl: string) => void>;
	/** Called for each successfully uploaded file with the API response. Useful in autoUpload mode. */
	onFileUploaded$?: QRL<(response: UploadedFileResponse) => void>;
	/** CSS aspect-ratio value for the widget (e.g. "16/9", "1/1", "4/3"). Defaults to "16/9". */
	aspectRatio?: string;
	/** HTML input name — emits hidden inputs so the form can read uploaded URLs */
	name?: string;
	/** Existing image URL for preview in edit forms. */
	currentUrl?: string;
	/** Existing stored key/value to keep when no new upload is selected. */
	currentValue?: string;
	/**
	 * Offer "Remove image": the form then sends an empty value for `name`. Only where the
	 * action treats an empty value as "no image".
	 */
	removable?: boolean;
}

export const ImageUploader = component$((props: ImageUploaderProps) => {
	useStyles$(coreStyles);
	useStyles$(dashboardStyles);
	useStyles$(imageEditorStyles);
	useStyles$(uploaderOverrides);

	// The admin page's scope (`/admin/[scope]/…`): module upload prefixes need a role on it.
	const uploadScope = useLocation().params.scope ?? "";
	const containerRef = useSignal<Element>();
	const uppyRef = useSignal<NoSerialize<Uppy>>();
	const uploadedValues = useSignal<string[]>([]);
	const selectedPreviewUrl = useSignal<string | null>(null);
	const isImageReady = useSignal(false);
	// One picture (all but the gallery): the picture itself is the drop and click target; Uppy's
	// own box only shows while the crop editor is open.
	const single = props.pipeline !== "gallery";
	const wrapperRef = useSignal<Element>();
	const fileInputRef = useSignal<HTMLInputElement>();
	const editing = useSignal(false);
	const uploading = useSignal(false);
	const dragOver = useSignal(false);
	const removed = useSignal(false);
	const pickError = useSignal("");
	const ready = useSignal(false);

	const cropAspectRatio = props.cropAspectRatio
		? (() => {
				const [width, height] = props.cropAspectRatio.split("/").map(Number);
				return width > 0 && height > 0 ? width / height : undefined;
			})()
		: undefined;

	// Initialise Uppy once the widget container is visible in the DOM.
	// biome-ignore lint/correctness/noQwikUseVisibleTask: Uppy needs the DOM container in the browser
	useVisibleTask$(
		({ cleanup }) => {
			// Compute pixel height from the container's current width + aspectRatio
			const [aw, ah] = (props.aspectRatio ?? "16/9").split("/").map(Number);
			// The wrapper: Uppy's own box may be hidden (one picture, no crop editor open).
			const containerWidth =
				(wrapperRef.value as HTMLElement)?.clientWidth || 600;
			const computedHeight = Math.round(containerWidth * (ah / aw));

			const uppy = new Uppy({
				debug: false,
				autoProceed: false,
				restrictions: {
					maxNumberOfFiles: props.pipeline === "gallery" ? 20 : 1,
					allowedFileTypes: ["image/*"],
				},
			})
				.use(Dashboard, {
					inline: true,
					target: containerRef.value as HTMLElement,
					width: "100%",
					height: computedHeight,
					hideProgressDetails: false,
					hideUploadButton: !props.autoUpload,
					proudlyDisplayPoweredByUppy: false,
					// Only set when cropping: an explicit undefined replaces Uppy's defaults (`plugins`
					// must stay a list, or the Dashboard throws on install).
					...(props.crop
						? {
								autoOpen: "imageEditor" as const,
								plugins: ["ImageEditor"],
								locale: {
									strings: { save: t("core.ui.imageUploader.confirmCrop") },
								},
							}
						: {}),
				})
				.use(ImageEditor, {
					target: Dashboard as any,
					quality: 1,
					cropperOptions: {
						aspectRatio: cropAspectRatio,
						viewMode: 1,
						background: false,
						autoCropArea: 1,
						responsive: true,
					},
					actions: {
						revert: true,
						rotate: false,
						granularRotate: false,
						flip: false,
						zoomIn: true,
						zoomOut: true,
						cropSquare: false,
						cropWidescreen: false,
						cropWidescreenVertical: false,
					},
				})
				.use(XHRUpload, {
					endpoint: "/api/images",
					formData: false,
					headers: {
						"x-upload-path": props.path,
						"x-pipeline": props.pipeline ?? "standard",
						...(uploadScope ? { "x-upload-scope": uploadScope } : {}),
					},
				});

			const updatePreview = (blob: Blob) => {
				if (selectedPreviewUrl.value) {
					URL.revokeObjectURL(selectedPreviewUrl.value);
				}
				selectedPreviewUrl.value = URL.createObjectURL(blob);
				props.onFileSelected$?.(selectedPreviewUrl.value);
			};

			let cropMoveCleanup: (() => void) | null = null;

			const attachCropMoveListener = () => {
				const imageEditorPlugin = uppy.getPlugin("ImageEditor") as any;
				if (!imageEditorPlugin?.cropper || !imageEditorPlugin?.imgElement)
					return;

				const { cropper, imgElement } = imageEditorPlugin;

				const onCropChange = () => {
					try {
						const canvas = cropper.getCroppedCanvas();
						canvas.toBlob(
							(blob: Blob | null) => {
								if (blob) updatePreview(blob);
							},
							"image/webp",
							0.95,
						);
					} catch (_err) {
						// ignore
					}
				};

				imgElement.addEventListener("cropmove", onCropChange);
				imgElement.addEventListener("cropend", onCropChange);
				imgElement.addEventListener("zoom", onCropChange);

				cropMoveCleanup = () => {
					imgElement.removeEventListener("cropmove", onCropChange);
					imgElement.removeEventListener("cropend", onCropChange);
					imgElement.removeEventListener("zoom", onCropChange);
				};
			};

			uppy.on("file-added", (file) => {
				const data = file.data;
				if (data instanceof Blob) {
					updatePreview(data);
				}

				// In auto-upload mode without crop editor, upload immediately.
				if (props.autoUpload && !props.crop) {
					void uppy.upload();
				}

				// Wait for ImageEditor to initialise the cropper, then attach live listeners
				if (props.crop) {
					// Retry a few times as the cropper may initialise lazily (on first edit action)
					let attempts = 0;
					const tryAttach = () => {
						attachCropMoveListener();
						const imageEditorPlugin = uppy.getPlugin("ImageEditor") as any;
						if (!imageEditorPlugin?.cropper && attempts++ < 10) {
							setTimeout(tryAttach, 200);
						}
					};
					setTimeout(tryAttach, 200);
				}
			});

			uppy.on("file-editor:complete", (updatedFile) => {
				editing.value = false;
				cropMoveCleanup?.();
				cropMoveCleanup = null;
				const data = updatedFile.data;
				if (data instanceof Blob) {
					updatePreview(data);
					// Update the file in Uppy's queue so it uploads the cropped version
					const fileId = updatedFile.id;
					if (fileId) {
						uppy.setFileState(fileId, { data });
					}
				}

				// In auto-upload mode with crop enabled, upload right after crop confirm.
				if (props.autoUpload) {
					void uppy.upload();
				} else if (props.crop) {
					isImageReady.value = true;
				}
			});

			uppy.on("file-editor:cancel", (file) => {
				cropMoveCleanup?.();
				cropMoveCleanup = null;
				editing.value = false;
				// Cancelled: the picture shown before stays.
				if (single && file) uppy.removeFile(file.id);
			});

			uppy.on("upload", () => {
				uploading.value = true;
			});

			uppy.on("file-removed", () => {
				if (selectedPreviewUrl.value) {
					URL.revokeObjectURL(selectedPreviewUrl.value);
					selectedPreviewUrl.value = null;
				}
			});

			// Handle completion inline — avoids QRL-as-callback issues
			uppy.on("complete", async (result) => {
				uploading.value = false;
				const successful = Array.isArray(result.successful)
					? result.successful
					: [];

				const values = successful
					// Persist object keys in forms; URLs may be presigned/temporary.
					.map((f: any) => f.response?.body?.filePath || f.response?.body?.url)
					.filter(Boolean) as string[];

				if (values.length > 0) {
					const existingValues = Array.isArray(uploadedValues.value)
						? uploadedValues.value
						: [];
					uploadedValues.value = [...existingValues, ...values];
				}

				// Notify per-file callbacks and wait for signal updates to propagate
				// (must happen before onSettled$ so callers see the updated URLs)
				for (const f of successful) {
					const body = (f as any).response?.body ?? {};
					if (body.url || body.filePath) {
						await props.onFileUploaded$?.({
							url: body.url,
							filePath: body.filePath,
							thumbnailPath: body.thumbnailPath,
						});
					}
				}

				// Wait for Qwik to reconcile the DOM (hidden inputs) before notifying
				await new Promise((r) => requestAnimationFrame(r));
				await props.onSettled$?.();
			});

			uppyRef.value = noSerialize(uppy);
			ready.value = true;

			cleanup(() => {
				cropMoveCleanup?.();
				if (selectedPreviewUrl.value) {
					URL.revokeObjectURL(selectedPreviewUrl.value);
				}
				uppy.destroy();
			});
			// On load, not when scrolled into view: Uppy's own box is hidden until cropping, and a
			// form's Save waits for every uploader below the fold.
		},
		{ strategy: "document-ready" },
	);

	// Watch the trigger signal and kick off the upload when it flips to true.
	// biome-ignore lint/correctness/noQwikUseVisibleTask: drives the browser-side Uppy instance
	useVisibleTask$(
		({ track }) => {
			if (!props.triggerSignal) return;
			const shouldTrigger = track(() => props.triggerSignal!.value);
			if (shouldTrigger && uppyRef.value) {
				const uppy = uppyRef.value;
				const fileCount = uppy.getFiles().length;
				if (fileCount === 0) {
					// No files selected — treat as settled so the form can still submit
					void props.onSettled$?.();
				} else {
					uppy.upload();
				}
			}
		},
		{ strategy: "document-ready" },
	);

	/** A picture chosen by clicking or dropping on it: replaces any picture chosen before. */
	const pick$ = $((file: File | undefined) => {
		const uppy = uppyRef.value;
		if (!file || !uppy) return;
		if (!file.type.startsWith("image/")) {
			pickError.value = t("core.ui.imageUploader.notAnImage");
			return;
		}
		pickError.value = "";
		removed.value = false;
		uppy.cancelAll();
		if (props.crop) editing.value = true;
		uppy.addFile({
			name: file.name,
			type: file.type,
			data: file,
			source: "Local",
		});
	});

	const shownUrl = removed.value
		? null
		: (selectedPreviewUrl.value ?? props.currentUrl ?? null);

	return (
		<div class="w-full" ref={wrapperRef}>
			{single && (
				<>
					<input
						ref={fileInputRef}
						type="file"
						accept="image/*"
						class="sr-only"
						tabIndex={-1}
						aria-hidden="true"
						onChange$={async (_, input) => {
							await pick$(input.files?.[0]);
							input.value = "";
						}}
					/>
					{!editing.value && (
						<button
							type="button"
							data-testid="image-uploader"
							data-ready={ready.value ? "true" : undefined}
							disabled={!ready.value || uploading.value}
							aria-label={
								shownUrl
									? t("core.ui.imageUploader.replace")
									: t("core.ui.imageUploader.choose")
							}
							class={[
								"group relative block w-full max-w-md overflow-hidden rounded-lg border-2 border-dashed text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
								dragOver.value
									? "border-primary bg-primary/5"
									: shownUrl
										? "border-transparent"
										: "border-gray-300 bg-gray-50 hover:border-gray-400",
							]}
							style={{ aspectRatio: props.aspectRatio ?? "16/9" }}
							onClick$={() => fileInputRef.value?.click()}
							preventdefault:dragover
							preventdefault:drop
							onDragOver$={() => {
								dragOver.value = true;
							}}
							onDragLeave$={() => {
								dragOver.value = false;
							}}
							onDrop$={async (e) => {
								dragOver.value = false;
								await pick$(e.dataTransfer?.files?.[0]);
							}}
						>
							{shownUrl ? (
								<>
									<img
										src={shownUrl}
										alt={
											selectedPreviewUrl.value
												? t("core.ui.imageUploader.selectedImagePreview")
												: t("core.ui.imageUploader.currentImage")
										}
										width={640}
										height={640}
										class="h-full w-full object-cover"
									/>
									{/* Always visible (touch screens have no hover). */}
									<span class="absolute bottom-2 right-2 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-gray-800 shadow-sm">
										{t("core.ui.imageUploader.change")}
									</span>
									<span
										class={[
											"absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-medium text-white transition-opacity",
											dragOver.value || uploading.value
												? "opacity-100"
												: "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
										]}
									>
										{uploading.value
											? t("core.ui.imageUploader.uploading")
											: t("core.ui.imageUploader.replace")}
									</span>
								</>
							) : (
								<span class="absolute inset-0 flex flex-col items-center justify-center gap-1 p-4 text-center text-sm text-gray-600">
									<span class="font-medium text-gray-800">
										{uploading.value
											? t("core.ui.imageUploader.uploading")
											: t("core.ui.imageUploader.choose")}
									</span>
									<span class="text-xs text-gray-500">
										{t("core.ui.imageUploader.chooseHint")}
									</span>
								</span>
							)}
						</button>
					)}
					{pickError.value && (
						<p class="mt-2 text-sm text-red-600" role="alert">
							{pickError.value}
						</p>
					)}
					{props.removable && props.name && shownUrl && !editing.value && (
						<button
							type="button"
							class="mt-2 text-sm text-gray-600 underline hover:text-red-700"
							onClick$={() => {
								uppyRef.value?.cancelAll();
								removed.value = true;
								isImageReady.value = false;
							}}
						>
							{t("core.ui.imageUploader.remove")}
						</button>
					)}
				</>
			)}

			{!single &&
				(selectedPreviewUrl.value || props.currentUrl) &&
				(uploadedValues.value?.length ?? 0) === 0 && (
					<div class="mb-3 rounded-sm border border-gray-200 overflow-hidden">
						<img
							src={selectedPreviewUrl.value ?? props.currentUrl ?? undefined}
							alt={
								selectedPreviewUrl.value
									? t("core.ui.imageUploader.selectedImagePreview")
									: t("core.ui.imageUploader.currentImage")
							}
							width={640}
							height={360}
							class="w-full h-auto object-cover"
							loading="lazy"
						/>
					</div>
				)}

			{!props.autoUpload && isImageReady.value && !editing.value && (
				<p class="text-sm text-green-600 font-medium mt-2">
					{t("core.ui.imageUploader.imageReadyWillBeUploaded")}
				</p>
			)}

			<div
				ref={containerRef}
				class={single && !editing.value ? "hidden" : undefined}
				style={{
					aspectRatio: props.aspectRatio ?? "16/9",
					width: "100%",
				}}
			/>
			{/* Hidden inputs so the surrounding form can read uploaded keys */}
			{props.name &&
				(uploadedValues.value?.length ?? 0) > 0 &&
				(uploadedValues.value ?? []).map((value, idx) => (
					<input
						key={String(idx)}
						type="hidden"
						name={props.name}
						value={value}
					/>
				))}

			{props.name &&
				(uploadedValues.value?.length ?? 0) === 0 &&
				props.currentValue &&
				!removed.value && (
					<input type="hidden" name={props.name} value={props.currentValue} />
				)}
			{props.name &&
				(uploadedValues.value?.length ?? 0) === 0 &&
				removed.value && <input type="hidden" name={props.name} value="" />}
		</div>
	);
});
