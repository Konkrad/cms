import type { RequestEventLoader } from "@qwik.dev/router";
import {
	ARTICLE_IMAGE_PATH,
	adminRecentContent,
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

/** How many of the latest pieces, notes and articles the page shows. */
const LIST_LIMIT = 100;

/** One chip of a row: a channel the item goes or went to. */
export interface ChannelChip {
	postId: string | null;
	label: string;
	status: PostStatus | "draft";
	url: string | null;
	error: string | null;
}

/** One row of the list: a piece, or a note or article written on its own. */
export interface MarketingRow {
	kind: "piece" | "note" | "article";
	id: string;
	format: string;
	title: string;
	excerpt: string;
	/** When it goes or went out; null = a draft. */
	when: string | null;
	chips: ChannelChip[];
	editHref: string;
}

/**
 * Server-only (route loader). The Marketing page: the piece being edited (`?edit=<id>`) and one
 * list of pieces and the site's notes and articles, newest first, drafts on top.
 */
export async function loadMarketing(event: RequestEventLoader) {
	const { scope, adminBase } = await requireModuleAdmin(event, {
		module: "marketing",
	});
	const search = event.url.searchParams.get("search")?.trim() ?? "";
	const editId = event.url.searchParams.get("edit");
	const base = `${adminBase}/marketing`;

	const [pieces, content] = await Promise.all([
		marketingService.list({ search, limit: LIST_LIMIT }),
		adminRecentContent({ search, limit: LIST_LIMIT }),
	]);
	// Notes and articles a piece created show under that piece only.
	const created = await marketingService.createdContentRefs(
		content.map((c) => `core:${c.type}:${c.id}`),
	);

	const rows: MarketingRow[] = [
		...pieces.map((piece) => ({
			kind: "piece" as const,
			id: piece.id,
			format: formatLabel(piece.format),
			title: piece.title,
			excerpt: piece.body.slice(0, 160),
			when: piece.publishAt,
			chips: piece.posts.map((post) => ({
				postId: post.id,
				label: channelLabel(post.channel),
				status: piece.publishAt ? post.status : ("draft" as const),
				url: post.resultUrl,
				error: post.error,
			})),
			editHref: `${base}?edit=${piece.id}`,
		})),
		...content
			.filter((c) => !created.has(`core:${c.type}:${c.id}`))
			.map((c) => ({
				kind: c.type,
				id: c.id,
				// Notes and articles written on their own: a text update or an article.
				format: formatLabel(c.type === "note" ? "text" : "article"),
				title: c.title ?? "",
				excerpt: c.excerpt,
				when: c.publishedAt,
				chips: [
					{
						postId: null,
						label: channelLabel("website"),
						status:
							c.reviewStatus === "in_review"
								? ("in_review" as const)
								: c.publishedAt
									? ("published" as const)
									: ("draft" as const),
						url: null,
						error: null,
					},
				],
				editHref: `${adminBase}/${c.type}s/${c.id}/edit`,
			})),
	].sort((a, b) => (b.when ?? "9999").localeCompare(a.when ?? "9999"));

	const piece = editId ? await marketingService.getById(editId) : undefined;
	if (piece) await requireWithinScope(event, scope, piece);
	const connected = socialPublisher.enabled();

	return {
		rows,
		search,
		base,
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

export type MarketingData = Awaited<ReturnType<typeof loadMarketing>>;
export type MarketingFormat = MarketingData["formats"][number] & {
	id: FormatId;
};
export type MarketingChannel = MarketingFormat["channels"][number];
