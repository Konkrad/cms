import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The n8n connection is an installation setting; tests switch it per case.
const settings = {
	n8nWebhookUrl: "",
	n8nSecret: "s3cret",
	n8nTimeoutSeconds: 5,
};
vi.mock("~/core", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/core")>()),
	moduleSettings: () => settings,
}));

import { pieceProblems } from "~/modules/marketing/formats";
import { publishDue } from "~/modules/marketing/publish";
import { marketingService } from "~/modules/marketing/service";
import {
	createTestUser,
	ensureRootScope,
	grantRootAdmin,
	openDb,
} from "./helpers";

type Piece = Parameters<typeof pieceProblems>[0];
const piece = (over: Partial<Piece> = {}): Piece => ({
	format: "short-video",
	title: "Summer camp",
	body: "Join us!",
	imageKey: null,
	videoKey: "public/marketing/videos/a.mp4",
	channels: { website: null, instagram: null },
	...over,
});

describe("pieceProblems", () => {
	it("asks each format for what it is made of", () => {
		expect(pieceProblems(piece())).toEqual([]);
		expect(pieceProblems(piece({ videoKey: null }))).toHaveLength(1);
		expect(
			pieceProblems(
				piece({
					format: "story",
					videoKey: null,
					channels: { instagram: null },
				}),
			),
		).toHaveLength(1);
		expect(
			pieceProblems(
				piece({
					format: "story",
					videoKey: null,
					imageKey: "public/articles/a.webp",
					channels: { instagram: null, telegram: null },
				}),
			),
		).toEqual([]);
		expect(
			pieceProblems(piece({ format: "text", body: " ", channels: {} })),
		).toHaveLength(1);
	});

	it("offers a format only on the channels that take it", () => {
		expect(
			pieceProblems(piece({ format: "text", channels: { instagram: null } })),
		).toHaveLength(1);
		expect(
			pieceProblems(
				piece({
					format: "story",
					imageKey: "public/articles/a.webp",
					channels: { website: null },
				}),
			),
		).toHaveLength(1);
	});

	it("checks each channel's text limit, with its own text", () => {
		const long = "x".repeat(1500);
		expect(
			pieceProblems(piece({ body: long, channels: { instagram: null } })),
		).toEqual([]);
		expect(
			pieceProblems(piece({ body: long, channels: { telegram: null } })),
		).toHaveLength(1);
		expect(
			pieceProblems(piece({ body: long, channels: { telegram: "Short" } })),
		).toEqual([]);
	});

	it("lets an article link from social channels only with the website", () => {
		const article = piece({
			format: "article",
			videoKey: null,
			body: "x".repeat(5000),
			channels: { linkedin: null },
		});
		expect(pieceProblems(article)).toHaveLength(1);
		// The post's text is the title, so the long body fits.
		expect(
			pieceProblems({
				...article,
				channels: { website: null, linkedin: null },
			}),
		).toEqual([]);
	});
});

describe("marketing pieces and publishing", () => {
	let author: string;
	let cleanupUser: () => void;
	const pieceIds: string[] = [];
	const noteIds: string[] = [];
	const past = new Date(Date.now() - 60_000).toISOString();

	beforeAll(() => {
		const user = createTestUser();
		author = user.userId;
		cleanupUser = user.cleanup;
		grantRootAdmin(author);
	});

	afterAll(() => {
		const db = openDb();
		for (const id of pieceIds)
			db.prepare("DELETE FROM marketing_pieces WHERE id = ?").run(id);
		for (const id of noteIds)
			db.prepare("DELETE FROM notes WHERE id = ?").run(id);
		db.close();
		cleanupUser();
		vi.unstubAllGlobals();
	});

	const save = async (
		channels: Parameters<typeof marketingService.save>[0]["channels"],
		publishAt: string | null,
		id?: string,
		format: Parameters<
			typeof marketingService.save
		>[0]["format"] = "short-video",
	) => {
		const piece = await marketingService.save(
			{
				scopeId: ensureRootScope(),
				format,
				title: "Summer camp",
				body: "Join us at the summer camp!",
				imageKey: null,
				videoKey: "public/marketing/videos/clip.mp4",
				publishAt,
				channels,
			},
			author,
			id,
		);
		if (!id) pieceIds.push(piece.id);
		return piece;
	};

	it("keeps the posts in line with the ticked channels", async () => {
		const piece = await save({ website: null, linkedin: "Own text" }, null);
		await save({ website: null, instagram: null }, null, piece.id);
		const saved = await marketingService.getById(piece.id);
		expect(saved?.posts.map((p) => p.channel).sort()).toEqual([
			"instagram",
			"website",
		]);
	});

	it("sends nothing for drafts or pieces not yet due", async () => {
		const draft = await save({ website: null }, null);
		const later = await save(
			{ website: null },
			new Date(Date.now() + 3_600_000).toISOString(),
		);
		const claimed = await marketingService.claimDue(new Date());
		const ids = claimed.map((p) => p.pieceId);
		expect(ids).not.toContain(draft.id);
		expect(ids).not.toContain(later.id);
	});

	it("publishes a due note on the website and claims each post once", async () => {
		const piece = await save({ website: null }, past);
		await publishDue({ now: new Date() });
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("published");
		expect(post.resultRef).toMatch(/^core:note:/);
		noteIds.push(String(post.resultRef?.split(":")[2]));
		const db = openDb();
		const note = db
			.prepare("SELECT body FROM notes WHERE id = ?")
			.get(noteIds.at(-1)) as { body: string };
		db.close();
		expect(note.body).toContain("Join us at the summer camp!");
		expect(note.body).toContain("public/marketing/videos/clip.mp4");
		expect(await marketingService.claimDue(new Date())).not.toContainEqual(
			expect.objectContaining({ id: post.id }),
		);
	});

	it("fails social posts while n8n is not connected, and retries them", async () => {
		settings.n8nWebhookUrl = "";
		const piece = await save({ linkedin: null }, past);
		await publishDue({ now: new Date() });
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("failed");
		expect(post.error).toBeTruthy();
		expect(await marketingService.retry(post.id)).toBe(true);
		expect((await marketingService.getPost(post.id))?.status).toBe("planned");
	});

	it("hands social posts to n8n with the secret and stores the link", async () => {
		settings.n8nWebhookUrl = "https://n8n.example.org/webhook/marketing";
		const fetchMock = vi.fn(async () =>
			Response.json({ url: "https://instagram.com/p/abc" }),
		);
		vi.stubGlobal("fetch", fetchMock);
		const piece = await save({ instagram: "Reel text" }, past);
		await publishDue({ now: new Date() });

		const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [
			string,
			RequestInit,
		];
		expect(url).toBe(settings.n8nWebhookUrl);
		expect((init.headers as Record<string, string>)["x-marketing-secret"]).toBe(
			"s3cret",
		);
		const body = JSON.parse(String(init.body));
		expect(body).toMatchObject({
			format: "short-video",
			channel: "instagram",
			text: "Reel text",
			link: null,
		});
		expect(body.videoUrl).toMatch(/^https?:\/\/.*clip\.mp4$/);
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("published");
		expect(post.resultUrl).toBe("https://instagram.com/p/abc");
	});

	it("posts an article on the website first and links to it", async () => {
		settings.n8nWebhookUrl = "https://n8n.example.org/webhook/marketing";
		const fetchMock = vi.fn(async () => Response.json({}));
		vi.stubGlobal("fetch", fetchMock);
		const piece = await save(
			{ website: null, telegram: null },
			past,
			undefined,
			"article",
		);
		await publishDue({ now: new Date() });
		const posts = (await marketingService.getById(piece.id))?.posts ?? [];
		const site = posts.find((p) => p.channel === "website");
		expect(site?.resultRef).toMatch(/^core:article:/);
		const db = openDb();
		db.prepare("DELETE FROM articles WHERE id = ?").run(
			site?.resultRef?.split(":")[2],
		);
		db.close();
		const body = JSON.parse(
			String(
				(fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1]
					.body,
			),
		);
		expect(body).toMatchObject({
			format: "article",
			channel: "telegram",
			text: "Summer camp",
		});
		expect(body.link).toMatch(/^https?:\/\/.*\/articles\//);
		expect(posts.find((p) => p.channel === "telegram")?.status).toBe(
			"published",
		);
	});

	it("stores n8n's reason when it refuses a post", async () => {
		settings.n8nWebhookUrl = "https://n8n.example.org/webhook/marketing";
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("Video too long", { status: 422 })),
		);
		const piece = await save({ instagram: null }, past);
		await publishDue({ now: new Date() });
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("failed");
		expect(post.error).toContain("422");
		expect(post.error).toContain("Video too long");
	});
});
