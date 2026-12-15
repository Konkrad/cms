import type { RequestEventLoader } from "@qwik.dev/router";
import {
	ARTICLE_IMAGE_PATH,
	publicImageUrlFromKey,
	requireModuleAdmin,
	requireWithinScope,
} from "~/core";
import type { ChannelId, FormatId, PostStatus } from "../format-ids";
import {
	channelAs,
	channelLabel,
	FORMATS,
	formatHint,
	formatLabel,
} from "../formats";
import { socialPublisher } from "../publisher";
import { marketingService } from "../service";

const LOCKED: PostStatus[] = ["sending", "published", "in_review"];

/**
 * Server-only (route loader). The piece form: a new piece, or the piece `params.id` (edit),
 * with every format, the channels that take it and what is already out.
 */
export async function loadMarketingPiece(event: RequestEventLoader) {
	const { scope, adminBase } = await requireModuleAdmin(event, {
		module: "marketing",
	});
	const piece = event.params.id
		? await marketingService.getById(event.params.id)
		: undefined;
	if (event.params.id) await requireWithinScope(event, scope, piece);
	const connected = socialPublisher.enabled();

	return {
		base: `${adminBase}/marketing`,
		connected,
		// Pictures go where articles keep theirs, so an article can use them as is.
		imagePath: ARTICLE_IMAGE_PATH,
		formats: FORMATS.map((f) => ({
			id: f.id,
			label: formatLabel(f.id),
			hint: formatHint(f.id),
			needs: f.needs,
			channels: (Object.keys(f.channels) as ChannelId[]).map((c) => {
				const post =
					piece?.format === f.id
						? piece.posts.find((p) => p.channel === c)
						: undefined;
				return {
					id: c,
					label: channelLabel(c),
					as: channelAs(f.id, c),
					maxText: f.channels[c]?.maxText ?? 0,
					available: c === "website" || connected,
					checked: !!post,
					// Out or on its way: stays, cannot be changed here.
					locked: !!post && LOCKED.includes(post.status),
					text: post?.text ?? "",
				};
			}),
		})),
		editing: piece
			? {
					id: piece.id,
					format: piece.format,
					// Something is out already: the format stays.
					formatLocked: piece.posts.some((p) => LOCKED.includes(p.status)),
					title: piece.title,
					body: piece.body,
					imageKey: piece.imageKey,
					imageUrl: publicImageUrlFromKey(piece.imageKey),
					videoKey: piece.videoKey,
					videoUrl: publicImageUrlFromKey(piece.videoKey),
					publishAt: piece.publishAt,
				}
			: null,
	};
}

export type MarketingPieceData = Awaited<ReturnType<typeof loadMarketingPiece>>;
export type MarketingFormat = MarketingPieceData["formats"][number] & {
	id: FormatId;
};
export type MarketingChannel = MarketingFormat["channels"][number];
