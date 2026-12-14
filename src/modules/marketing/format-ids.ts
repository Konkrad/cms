/**
 * The formats a marketing piece can go out as (pure: the schema and drizzle-kit load it).
 * `<network>.<kind>`: the network decides who publishes it (website = the CMS itself, the rest
 * = the social publisher), the kind what the network makes of it.
 */
export const FORMAT_IDS = [
	"website.note",
	"website.article",
	"instagram.post",
	"instagram.reel",
	"instagram.story",
	"linkedin.post",
	"telegram.post",
] as const;

export type FormatId = (typeof FORMAT_IDS)[number];

export const POST_STATUSES = [
	"planned",
	"sending",
	"published",
	"in_review",
	"failed",
] as const;

export type PostStatus = (typeof POST_STATUSES)[number];
