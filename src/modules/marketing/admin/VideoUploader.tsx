import { component$, useSignal } from "@qwik.dev/core";
import { useLocation } from "@qwik.dev/router";
import { t } from "~/core/ui";

/** Where marketing videos are stored (the module's `uploads` prefix). */
export const VIDEO_PATH = "public/marketing/videos";

/**
 * Picks a video and uploads it at once (`/api/images`, pipeline `video`); the form gets its
 * key in the hidden input `name`. Shows the current video, and offers to remove it.
 */
export const VideoUploader = component$<{
	name: string;
	currentKey: string | null;
	currentUrl: string | null;
}>((props) => {
	const scope = useLocation().params.scope ?? "";
	const key = useSignal(props.currentKey ?? "");
	const preview = useSignal(props.currentUrl ?? "");
	const state = useSignal<"idle" | "uploading" | "failed">("idle");

	return (
		<div class="space-y-2" data-testid="video-uploader">
			<input type="hidden" name={props.name} value={key.value} />
			{preview.value && (
				// biome-ignore lint/a11y/useMediaCaption: a marketing clip the admin just chose
				<video src={preview.value} controls class="max-h-64 rounded-lg" />
			)}
			<div class="flex items-center gap-3">
				<input
					type="file"
					accept="video/mp4,video/quicktime,video/webm"
					aria-label={t("marketing.admin.chooseVideo")}
					class="text-sm"
					disabled={state.value === "uploading"}
					onChange$={async (_, input) => {
						const file = input.files?.[0];
						if (!file) return;
						state.value = "uploading";
						const response = await fetch("/api/images", {
							method: "POST",
							body: file,
							headers: {
								"content-type": file.type,
								"x-pipeline": "video",
								"x-upload-path": VIDEO_PATH,
								"x-upload-scope": scope,
							},
						});
						const result = response.ok
							? ((await response.json()) as { filePath?: string })
							: {};
						if (!result.filePath) {
							state.value = "failed";
							return;
						}
						key.value = result.filePath;
						preview.value = URL.createObjectURL(file);
						state.value = "idle";
						input.value = "";
					}}
				/>
				{key.value && (
					<button
						type="button"
						class="text-sm text-red-600 hover:text-red-800"
						onClick$={() => {
							key.value = "";
							preview.value = "";
						}}
					>
						{t("marketing.admin.removeVideo")}
					</button>
				)}
			</div>
			{state.value === "uploading" && (
				<p class="text-sm text-gray-600">{t("marketing.admin.uploading")}</p>
			)}
			{state.value === "failed" && (
				<p class="text-sm text-red-600">{t("marketing.admin.uploadFailed")}</p>
			)}
		</div>
	);
});
