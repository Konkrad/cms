/**
 * Formats and channels (pure: the schema and drizzle-kit load it). A format is what is made,
 * whatever the service (a short video, a story); a channel is where it goes (the website,
 * Instagram). Each channel shows a format its own way: a short video is a reel on Instagram
 * and a note with the video on the website.
 */
export const FORMAT_IDS = [
	"short-video",
	"story",
	"picture",
	"text",
	"article",
] as const;

export type FormatId = (typeof FORMAT_IDS)[number];

export const CHANNEL_IDS = [
	"website",
	"instagram",
	"linkedin",
	"telegram",
] as const;

export type ChannelId = (typeof CHANNEL_IDS)[number];

export const POST_STATUSES = [
	"planned",
	"sending",
	"published",
	"in_review",
	"failed",
] as const;

export type PostStatus = (typeof POST_STATUSES)[number];
