import {
	articles,
	ContentInputError,
	getAppUrl,
	notes,
	publicImageUrlFromKey,
	t,
} from "~/core";
import { channelText, formatRule } from "./formats";
import { PublishError, socialPublisher } from "./publisher";
import { type DuePost, marketingService } from "./service";

/**
 * Sends the posts that are due (schedule `marketing.publish`, every minute). On the website a
 * piece becomes a public note (an article for the article format) of the piece's scope by its
 * author (through core, so review applies when the author needs it); the other channels go to
 * the social publisher. A failure is
 * stored on the post (Retry on the Marketing page); one post failing never stops the others.
 */
export async function publishDue({ now }: { now: Date }): Promise<void> {
	for (const post of await marketingService.claimDue(now)) {
		try {
			await marketingService.finish(post.id, await publishOne(post));
		} catch (err) {
			if (!(err instanceof PublishError || err instanceof ContentInputError))
				throw err;
			await marketingService.finish(post.id, {
				status: "failed",
				error: err.message,
			});
		}
	}
}

async function publishOne(post: DuePost) {
	const { piece } = post;
	const format = piece.format;
	const text = channelText(format, post.channel, piece, post.text);
	if (post.channel === "website" && format === "article") {
		const article = await articles.create({
			scopeId: piece.scopeId,
			title: piece.title,
			featuredImage: piece.imageKey,
			body: paragraphs(text),
			visibility: "public",
			authorId: piece.authorId,
		});
		return website(article, "article");
	}
	if (post.channel === "website") {
		const note = await notes.create({
			scopeId: piece.scopeId,
			body: `<p>${escapeHtml(text)}${mediaLink(piece)}</p>`,
			visibility: "public",
			authorId: piece.authorId,
		});
		return website(note, "note");
	}
	if (!socialPublisher.enabled())
		throw new PublishError(t("marketing.problem.notConnected"));
	let link: string | null = null;
	if (formatRule(format).channels[post.channel]?.linksToWebsite) {
		link = await marketingService.websiteUrl(piece.id);
		if (!link) throw new PublishError(t("marketing.problem.websiteNotOut"));
		link = absolute(link);
	}
	const result = await socialPublisher.publish({
		id: post.id,
		pieceId: piece.id,
		format,
		channel: post.channel,
		title: piece.title,
		text,
		imageUrl: absolute(publicImageUrlFromKey(piece.imageKey)),
		videoUrl: absolute(publicImageUrlFromKey(piece.videoKey)),
		link,
	});
	return { status: "published" as const, resultUrl: result.url };
}

function website(
	item: { id: string; url: string; inReview: boolean },
	type: "note" | "article",
) {
	return {
		status: item.inReview ? ("in_review" as const) : ("published" as const),
		resultRef: `core:${type}:${item.id}`,
		resultUrl: item.url,
	};
}

/** A note has no picture or video: it links to them. */
function mediaLink(piece: DuePost["piece"]): string {
	if (piece.videoKey) return ` ${videoLink(piece.videoKey)}`;
	const image = absolute(publicImageUrlFromKey(piece.imageKey));
	return image
		? ` <a href="${escapeHtml(image)}">${escapeHtml(t("marketing.website.picture"))}</a>`
		: "";
}

function videoLink(key: string): string {
	const url = absolute(publicImageUrlFromKey(key)) ?? "";
	return `<a href="${escapeHtml(url)}">${escapeHtml(t("marketing.website.video"))}</a>`;
}

/** Plain text to paragraphs: blank lines split them, single line breaks stay. */
function paragraphs(text: string): string {
	return text
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
		.join("");
}

/** Media URLs must be absolute for the networks and in notes (`VITE_S3_BASE_URL` may be a path). */
function absolute(url: string | null): string | null {
	if (!url) return null;
	return /^https?:\/\//.test(url) ? url : new URL(url, getAppUrl()).toString();
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}
