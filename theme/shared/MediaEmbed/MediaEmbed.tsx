import { component$, useSignal } from "@qwik.dev/core";
import { t } from "~/contracts/i18n";
import type { VideoEmbed } from "./embeds";

const PROVIDER_NAME = { youtube: "YouTube", vimeo: "Vimeo" } as const;

/**
 * A video under a note. A player from another site loads only after a click (nothing is
 * fetched from YouTube or Vimeo before the visitor asks for it); a video file plays inline.
 */
export const MediaEmbed = component$<{ embed: VideoEmbed }>(({ embed }) => {
	const playing = useSignal(false);

	if (embed.kind === "file") {
		return (
			// biome-ignore lint/a11y/useMediaCaption: a video file someone linked to, no caption track is available
			<video
				src={embed.src}
				controls
				preload="metadata"
				class="w-full aspect-video bg-primary-dark"
				data-testid="note-video"
			/>
		);
	}

	return (
		<div
			class="relative w-full aspect-video bg-primary-dark overflow-hidden"
			data-testid="note-video"
		>
			{playing.value ? (
				<iframe
					src={`${embed.src}?autoplay=1`}
					title={t("theme.mediaEmbed.video")}
					class="absolute inset-0 w-full h-full"
					allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
					allowFullscreen
				/>
			) : (
				<button
					type="button"
					onClick$={() => {
						playing.value = true;
					}}
					class="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-3 text-white cursor-pointer group"
				>
					<span class="w-16 h-16 rounded-full bg-white/15 group-hover:bg-white/25 flex items-center justify-center transition-colors">
						<svg
							aria-hidden="true"
							viewBox="0 0 24 24"
							class="w-7 h-7 ml-1"
							fill="currentColor"
						>
							<path d="M8 5v14l11-7z" />
						</svg>
					</span>
					<span class="text-sm font-medium">
						{t("theme.mediaEmbed.playVideo")}
					</span>
					<span class="text-xs text-white/70 px-6 text-center">
						{t("theme.mediaEmbed.loadsFrom", {
							provider: PROVIDER_NAME[embed.provider],
						})}
					</span>
				</button>
			)}
		</div>
	);
});
