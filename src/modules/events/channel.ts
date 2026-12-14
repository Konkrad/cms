import type { RequestEventCommon } from "@qwik.dev/router";

/**
 * Campaign channels (#145): a link to an event may carry `?utm_source=<channel>` (e.g.
 * instagram, newsletter). The channel's name alone is kept in a short-lived cookie, and stored
 * with the visitor's first yes or maybe and with their orders, so the statistics can say which
 * channel brings people who buy. Nothing is stored for people who only look. Server-only.
 */

/** Cookie holding nothing but the channel's name. */
export const CHANNEL_COOKIE = "event_channel";
/** How long a channel is remembered after following a link. */
export const CHANNEL_DAYS = 7;
const MAX_LENGTH = 32;

/**
 * A channel name as stored: lower case, letters, digits, `-` and `_` only (other characters
 * become `-`), at most 32 characters; null when nothing is left.
 */
export function normalizeChannel(
	raw: string | null | undefined,
): string | null {
	const name = (raw ?? "")
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, MAX_LENGTH)
		.replace(/-+$/, "");
	return name || null;
}

/**
 * Remembers the channel of a link to an event page (`utm_source`) in the cookie; a newer link
 * replaces it. Pages without a code leave the cookie as it is.
 */
export function rememberChannel(event: RequestEventCommon): void {
	const channel = normalizeChannel(event.url.searchParams.get("utm_source"));
	if (!channel) return;
	event.cookie.set(CHANNEL_COOKIE, channel, {
		path: "/",
		httpOnly: true,
		secure: event.url.protocol === "https:",
		sameSite: "Lax",
		maxAge: [CHANNEL_DAYS, "days"],
	});
}

/** The channel the visitor came by in the last days, if any. */
export function channelOf(event: RequestEventCommon): string | null {
	return normalizeChannel(event.cookie.get(CHANNEL_COOKIE)?.value);
}
