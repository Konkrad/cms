/**
 * Videos a link points to, for players under a note and in the video block. Only known
 * players are embedded (YouTube's privacy-enhanced domain, Vimeo) and direct video files;
 * every other link stays a link.
 */

export type VideoEmbed =
	| { kind: "player"; provider: "youtube" | "vimeo"; src: string; url: string }
	| { kind: "file"; src: string; url: string };

/** The player for a video link, or null when the link is no video. */
export function videoEmbed(url: string): VideoEmbed | null {
	const youtube = url.match(
		/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
	);
	if (youtube) {
		return {
			kind: "player",
			provider: "youtube",
			src: `https://www.youtube-nocookie.com/embed/${youtube[1]}`,
			url,
		};
	}
	const vimeo = url.match(/^https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/);
	if (vimeo) {
		return {
			kind: "player",
			provider: "vimeo",
			src: `https://player.vimeo.com/video/${vimeo[1]}`,
			url,
		};
	}
	if (/^https?:\/\/[^\s"]+\.(mp4|webm|ogg)(\?[^\s"]*)?$/i.test(url)) {
		return { kind: "file", src: url, url };
	}
	return null;
}

const HREF = /<a\b[^>]*\bhref="([^"]+)"/gi;

function decodeHref(href: string): string {
	return href.replace(/&amp;/g, "&");
}

/** The videos the links of a note's (sanitized) HTML point to, each once, at most `max`. */
export function videoEmbedsIn(html: string, max = 2): VideoEmbed[] {
	const found: VideoEmbed[] = [];
	const seen = new Set<string>();
	for (const [, href] of html.matchAll(HREF)) {
		const embed = videoEmbed(decodeHref(href));
		if (embed && !seen.has(embed.src)) {
			seen.add(embed.src);
			found.push(embed);
			if (found.length === max) break;
		}
	}
	return found;
}

/**
 * The note's HTML without links that are nothing but the address of a video shown as a player
 * below (`<a href="X">X</a>`): the player replaces them. Links with their own text stay.
 */
export function withoutBareVideoLinks(
	html: string,
	embeds: VideoEmbed[],
): string {
	if (embeds.length === 0) return html;
	const urls = new Set(embeds.map((e) => e.url));
	return html
		.replace(
			/<a\b[^>]*\bhref="([^"]+)"[^>]*>([^<]*)<\/a>/gi,
			(link, href, text) => {
				const url = decodeHref(href);
				return urls.has(url) && decodeHref(text.trim()) === url ? "" : link;
			},
		)
		.replace(/<p>\s*<\/p>/g, "");
}
