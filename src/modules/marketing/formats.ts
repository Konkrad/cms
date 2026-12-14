import { NOTE_MAX_LENGTH, t } from "~/core";
import type { FormatId } from "./format-ids";

/**
 * What each format needs. Checked when a piece is saved (`formatProblems`); the shape and
 * length of a video are only hinted at (the network refuses what it cannot take, and the post
 * then shows as failed with the network's reason).
 */
export interface FormatRule {
	id: FormatId;
	/** `website` is published by the CMS itself, every other network through the publisher. */
	network: "website" | "instagram" | "linkedin" | "telegram";
	/** optional = text, media if any; required = needs an image or a video; video = needs a video. */
	media: "optional" | "required" | "video";
	/** Longest text the network takes; 0 = the format shows no text (stories). */
	maxText: number;
	/** Shorter limit when media is attached (a Telegram caption). */
	maxTextWithMedia?: number;
	/** Needs the piece's title (articles). */
	needsTitle?: boolean;
}

export const FORMATS: readonly FormatRule[] = [
	{
		id: "website.note",
		network: "website",
		media: "optional",
		maxText: NOTE_MAX_LENGTH,
	},
	{
		id: "website.article",
		network: "website",
		media: "optional",
		maxText: 100_000,
		needsTitle: true,
	},
	// Instagram limits: caption 2,200 characters; reels and stories are vertical (9:16).
	{
		id: "instagram.post",
		network: "instagram",
		media: "required",
		maxText: 2200,
	},
	{ id: "instagram.reel", network: "instagram", media: "video", maxText: 2200 },
	{
		id: "instagram.story",
		network: "instagram",
		media: "required",
		maxText: 0,
	},
	{
		id: "linkedin.post",
		network: "linkedin",
		media: "optional",
		maxText: 3000,
	},
	// Telegram: 4,096 characters per message, 1,024 as a photo or video caption.
	{
		id: "telegram.post",
		network: "telegram",
		media: "optional",
		maxText: 4096,
		maxTextWithMedia: 1024,
	},
];

export const formatRule = (id: FormatId): FormatRule => {
	const rule = FORMATS.find((f) => f.id === id);
	if (!rule) throw new Error(`Unknown marketing format: ${id}`);
	return rule;
};

export const isWebsiteFormat = (id: FormatId) =>
	formatRule(id).network === "website";

const LABELS: Record<FormatId, () => string> = {
	"website.note": () => t("marketing.format.websiteNote"),
	"website.article": () => t("marketing.format.websiteArticle"),
	"instagram.post": () => t("marketing.format.instagramPost"),
	"instagram.reel": () => t("marketing.format.instagramReel"),
	"instagram.story": () => t("marketing.format.instagramStory"),
	"linkedin.post": () => t("marketing.format.linkedinPost"),
	"telegram.post": () => t("marketing.format.telegramPost"),
};

const HINTS: Record<FormatId, () => string> = {
	"website.note": () => t("marketing.formatHint.websiteNote"),
	"website.article": () => t("marketing.formatHint.websiteArticle"),
	"instagram.post": () => t("marketing.formatHint.instagramPost"),
	"instagram.reel": () => t("marketing.formatHint.instagramReel"),
	"instagram.story": () => t("marketing.formatHint.instagramStory"),
	"linkedin.post": () => t("marketing.formatHint.linkedinPost"),
	"telegram.post": () => t("marketing.formatHint.telegramPost"),
};

/** The format's name in the admin ("Instagram reel"). */
export const formatLabel = (id: FormatId) => LABELS[id]();

/** What the format expects, shown under its checkbox. */
export const formatHint = (id: FormatId) => HINTS[id]();

/** What one format would send: the piece with this format's own text, if it has one. */
export interface FormatContent {
	title: string;
	text: string;
	imageKey: string | null;
	videoKey: string | null;
}

/** Why `content` cannot go out as `id` (translated messages; empty = fine). */
export function formatProblems(id: FormatId, content: FormatContent): string[] {
	const rule = formatRule(id);
	const label = formatLabel(id);
	const problems: string[] = [];
	const hasMedia = !!(content.imageKey || content.videoKey);
	if (rule.media === "video" && !content.videoKey)
		problems.push(t("marketing.problem.needsVideo", { format: label }));
	else if (rule.media === "required" && !hasMedia)
		problems.push(t("marketing.problem.needsMedia", { format: label }));
	if (rule.needsTitle && !content.title.trim())
		problems.push(t("marketing.problem.needsTitle", { format: label }));
	if (rule.maxText > 0 && !content.text.trim() && rule.media !== "required")
		problems.push(t("marketing.problem.needsText", { format: label }));
	const max =
		hasMedia && rule.maxTextWithMedia ? rule.maxTextWithMedia : rule.maxText;
	if (max > 0 && content.text.length > max)
		problems.push(
			t("marketing.problem.tooLong", {
				format: label,
				max,
				length: content.text.length,
			}),
		);
	return problems;
}
