import { NOTE_MAX_LENGTH, t } from "~/core";
import type { ChannelId, FormatId } from "./format-ids";

/**
 * What each format is made of, and how each channel shows it. A new channel is one more entry
 * in the formats it supports; a new format one more entry here. Checked when a piece is saved
 * (`pieceProblems`); the shape and length of a video are only hinted at (a channel that
 * refuses it makes the post fail, with its reason).
 */
export interface FormatRule {
	id: FormatId;
	/** What the piece must have; "optional" fields are offered, "none" are not. */
	needs: {
		text: "required" | "optional" | "none";
		picture: "required" | "optional" | "none";
		video: "required" | "optional" | "none";
		/** The website shows a title (articles). */
		title: boolean;
	};
	/** The channels that take this format. */
	channels: Partial<Record<ChannelId, ChannelRule>>;
}

export interface ChannelRule {
	/** Longest text the channel takes for this format; 0 = it shows no text. */
	maxText: number;
	/** The text sent when the post has no own text: the piece's text, or its title. */
	defaultText?: "body" | "title";
	/** Links to the piece's website article, so the website channel must be ticked too. */
	linksToWebsite?: boolean;
}

// Limits: Instagram captions 2,200 characters; LinkedIn posts 3,000; Telegram messages 4,096
// and photo/video captions 1,024; website notes NOTE_MAX_LENGTH.
export const FORMATS: readonly FormatRule[] = [
	{
		id: "short-video",
		needs: {
			text: "optional",
			picture: "none",
			video: "required",
			title: false,
		},
		channels: {
			website: { maxText: NOTE_MAX_LENGTH },
			instagram: { maxText: 2200 },
			linkedin: { maxText: 3000 },
			telegram: { maxText: 1024 },
		},
	},
	{
		id: "story",
		needs: {
			text: "none",
			picture: "optional",
			video: "optional",
			title: false,
		},
		channels: { instagram: { maxText: 0 }, telegram: { maxText: 0 } },
	},
	{
		id: "picture",
		needs: {
			text: "optional",
			picture: "required",
			video: "none",
			title: false,
		},
		channels: {
			website: { maxText: NOTE_MAX_LENGTH },
			instagram: { maxText: 2200 },
			linkedin: { maxText: 3000 },
			telegram: { maxText: 1024 },
		},
	},
	{
		id: "text",
		needs: { text: "required", picture: "none", video: "none", title: false },
		channels: {
			website: { maxText: NOTE_MAX_LENGTH },
			linkedin: { maxText: 3000 },
			telegram: { maxText: 4096 },
		},
	},
	{
		id: "article",
		needs: {
			text: "required",
			picture: "optional",
			video: "none",
			title: true,
		},
		channels: {
			website: { maxText: 100_000 },
			linkedin: { maxText: 3000, defaultText: "title", linksToWebsite: true },
			telegram: { maxText: 4096, defaultText: "title", linksToWebsite: true },
		},
	},
];

export const formatRule = (id: FormatId): FormatRule => {
	const rule = FORMATS.find((f) => f.id === id);
	if (!rule) throw new Error(`Unknown marketing format: ${id}`);
	return rule;
};

const FORMAT_LABELS: Record<FormatId, () => string> = {
	"short-video": () => t("marketing.format.shortVideo"),
	story: () => t("marketing.format.story"),
	picture: () => t("marketing.format.picture"),
	text: () => t("marketing.format.text"),
	article: () => t("marketing.format.article"),
};

const FORMAT_HINTS: Record<FormatId, () => string> = {
	"short-video": () => t("marketing.formatHint.shortVideo"),
	story: () => t("marketing.formatHint.story"),
	picture: () => t("marketing.formatHint.picture"),
	text: () => t("marketing.formatHint.text"),
	article: () => t("marketing.formatHint.article"),
};

const CHANNEL_LABELS: Record<ChannelId, () => string> = {
	website: () => t("marketing.channel.website"),
	instagram: () => t("marketing.channel.instagram"),
	linkedin: () => t("marketing.channel.linkedin"),
	telegram: () => t("marketing.channel.telegram"),
};

/** How a channel shows a format ("Instagram: reel"), under its checkbox. */
const CHANNEL_AS: Record<FormatId, Partial<Record<ChannelId, () => string>>> = {
	"short-video": {
		website: () => t("marketing.as.noteWithVideo"),
		instagram: () => t("marketing.as.reel"),
		linkedin: () => t("marketing.as.videoPost"),
		telegram: () => t("marketing.as.videoPost"),
	},
	story: {
		instagram: () => t("marketing.as.story"),
		telegram: () => t("marketing.as.telegramStory"),
	},
	picture: {
		website: () => t("marketing.as.noteWithPicture"),
		instagram: () => t("marketing.as.post"),
		linkedin: () => t("marketing.as.post"),
		telegram: () => t("marketing.as.post"),
	},
	text: {
		website: () => t("marketing.as.note"),
		linkedin: () => t("marketing.as.post"),
		telegram: () => t("marketing.as.post"),
	},
	article: {
		website: () => t("marketing.as.article"),
		linkedin: () => t("marketing.as.linkPost"),
		telegram: () => t("marketing.as.linkPost"),
	},
};

export const formatLabel = (id: FormatId) => FORMAT_LABELS[id]();
export const formatHint = (id: FormatId) => FORMAT_HINTS[id]();
export const channelLabel = (id: ChannelId) => CHANNEL_LABELS[id]();
export const channelAs = (format: FormatId, channel: ChannelId) =>
	CHANNEL_AS[format][channel]?.() ?? "";

/** The piece as saved; `channels` maps each ticked channel to its own text (null = default). */
export interface PieceContent {
	format: FormatId;
	title: string;
	body: string;
	imageKey: string | null;
	videoKey: string | null;
	channels: Partial<Record<ChannelId, string | null>>;
}

/** The text a channel gets: its own, or the format's default (the piece's text or title). */
export function channelText(
	format: FormatId,
	channel: ChannelId,
	piece: { title: string; body: string },
	own: string | null,
): string {
	const rule = formatRule(format).channels[channel];
	if (!rule || rule.maxText === 0) return "";
	if (own) return own;
	return rule.defaultText === "title" ? piece.title : piece.body;
}

/** Why `piece` cannot be saved as it is (translated messages; empty = fine). */
export function pieceProblems(piece: PieceContent): string[] {
	const rule = formatRule(piece.format);
	const format = formatLabel(piece.format);
	const problems: string[] = [];
	if (rule.needs.video === "required" && !piece.videoKey)
		problems.push(t("marketing.problem.needsVideo", { format }));
	if (rule.needs.picture === "required" && !piece.imageKey)
		problems.push(t("marketing.problem.needsPicture", { format }));
	// A story is a picture or a video.
	if (piece.format === "story" && !piece.imageKey && !piece.videoKey)
		problems.push(t("marketing.problem.needsMedia", { format }));
	if (rule.needs.title && !piece.title.trim())
		problems.push(t("marketing.problem.needsTitle", { format }));
	if (rule.needs.text === "required" && !piece.body.trim())
		problems.push(t("marketing.problem.needsText", { format }));

	for (const [id, own] of Object.entries(piece.channels)) {
		const channel = id as ChannelId;
		const channelRule = rule.channels[channel];
		const name = channelLabel(channel);
		if (!channelRule) {
			problems.push(
				t("marketing.problem.notSupported", { channel: name, format }),
			);
			continue;
		}
		if (channelRule.linksToWebsite && !("website" in piece.channels))
			problems.push(t("marketing.problem.needsWebsite", { channel: name }));
		const text = channelText(piece.format, channel, piece, own);
		if (channelRule.maxText > 0 && text.length > channelRule.maxText)
			problems.push(
				t("marketing.problem.tooLong", {
					channel: name,
					max: channelRule.maxText,
					length: text.length,
				}),
			);
	}
	return problems;
}
