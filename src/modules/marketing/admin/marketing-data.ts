import type { RequestEventLoader } from "@qwik.dev/router";
import {
	ARTICLE_IMAGE_PATH,
	adminRecentContent,
	publicImageUrlFromKey,
	requireModuleAdmin,
	requireWithinScope,
} from "~/core";
import type { FormatId, PostStatus } from "../format-ids";
import { FORMATS, formatHint, formatLabel } from "../formats";
import { socialPublisher } from "../publisher";
import { marketingService } from "../service";

/** How many of the latest pieces, notes and articles the page shows. */
const LIST_LIMIT = 100;

/** One chip of a row: where the item goes or went. */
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
			title: piece.title,
			excerpt: piece.body.slice(0, 160),
			when: piece.publishAt,
			chips: piece.posts.map((post) => ({
				postId: post.id,
				label: formatLabel(post.format),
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
				title: c.title ?? "",
				excerpt: c.excerpt,
				when: c.publishedAt,
				chips: [
					{
						postId: null,
						label: formatLabel(
							c.type === "note" ? "website.note" : "website.article",
						),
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
		formats: FORMATS.map((f) => {
			const post = piece?.posts.find((p) => p.format === f.id);
			return {
				id: f.id,
				label: formatLabel(f.id),
				hint: formatHint(f.id),
				available: f.network === "website" || connected,
				checked: !!post,
				// Out or on its way: stays, cannot be changed here.
				locked:
					!!post &&
					(["sending", "published", "in_review"] as PostStatus[]).includes(
						post.status,
					),
				text: post?.text ?? "",
			};
		}),
		editing: piece
			? {
					id: piece.id,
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
