import { describe, expect, it } from "vitest";
import {
	videoEmbed,
	videoEmbedsIn,
	withoutBareVideoLinks,
} from "~theme/shared/MediaEmbed/embeds";

describe("video links in notes", () => {
	it("turns YouTube and Vimeo links into privacy-friendly players", () => {
		expect(
			videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
		).toMatchObject({
			kind: "player",
			src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
		});
		expect(videoEmbed("https://youtu.be/dQw4w9WgXcQ")?.kind).toBe("player");
		expect(videoEmbed("https://www.youtube.com/shorts/dQw4w9WgXcQ")?.kind).toBe(
			"player",
		);
		expect(videoEmbed("https://vimeo.com/76979871")).toMatchObject({
			src: "https://player.vimeo.com/video/76979871",
		});
		expect(videoEmbed("https://example.com/clip.mp4")?.kind).toBe("file");
	});

	it("leaves other links alone", () => {
		expect(videoEmbed("https://example.com/page")).toBeNull();
		expect(videoEmbed("javascript:alert(1)//youtu.be/dQw4w9WgXcQ")).toBeNull();
		expect(
			videoEmbed("https://evil.example/?youtube.com/watch?v=dQw4w9WgXcQ"),
		).toBeNull();
	});

	it("finds each video of a note once, up to the limit", () => {
		const html =
			'<p><a href="https://youtu.be/dQw4w9WgXcQ">a</a> <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ&amp;t=3">b</a> <a href="https://vimeo.com/1">c</a> <a href="https://vimeo.com/2">d</a></p>';
		expect(videoEmbedsIn(html).map((e) => e.src)).toEqual([
			"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
			"https://player.vimeo.com/video/1",
		]);
	});

	it("drops links that are only the video's address, keeps worded links", () => {
		const html =
			'<p>Recap!</p><p><a href="https://youtu.be/dQw4w9WgXcQ">https://youtu.be/dQw4w9WgXcQ</a></p><p><a href="https://vimeo.com/1">our film</a></p>';
		const embeds = videoEmbedsIn(html);
		expect(withoutBareVideoLinks(html, embeds)).toBe(
			'<p>Recap!</p><p><a href="https://vimeo.com/1">our film</a></p>',
		);
	});
});
