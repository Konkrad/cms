import type { RequestEventLoader } from "@qwik.dev/router";
import { adminRecentContent, requireModuleAdmin } from "~/core";
import type { PostStatus } from "../format-ids";
import { channelLabel, formatLabel } from "../formats";
import { marketingService } from "../service";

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
 * Server-only (route loader). The Marketing page: one list of pieces and the site's notes and
 * articles, newest first, drafts on top.
 */
export async function loadMarketingList(event: RequestEventLoader) {
	const { adminBase } = await requireModuleAdmin(event, {
		module: "marketing",
	});
	const search = event.url.searchParams.get("search")?.trim() ?? "";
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
			editHref: `${base}/${piece.id}/edit`,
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

	return { rows, search, base };
}

export type MarketingListData = Awaited<ReturnType<typeof loadMarketingList>>;
