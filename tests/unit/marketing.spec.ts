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

import { formatProblems } from "~/modules/marketing/formats";
import { publishDue } from "~/modules/marketing/publish";
import { marketingService } from "~/modules/marketing/service";
import {
	createTestUser,
	ensureRootScope,
	grantRootAdmin,
	openDb,
} from "./helpers";

const content = (over: Partial<Parameters<typeof formatProblems>[1]> = {}) => ({
	title: "Summer camp",
	text: "Join us!",
	imageKey: null,
	videoKey: null,
	...over,
});

describe("formatProblems", () => {
	it("asks a reel for a video and a story for a picture or video", () => {
		expect(formatProblems("instagram.reel", content())).toHaveLength(1);
		expect(
			formatProblems(
				"instagram.reel",
				content({ videoKey: "public/marketing/videos/a.mp4" }),
			),
		).toEqual([]);
		expect(formatProblems("instagram.story", content())).toHaveLength(1);
		expect(
			formatProblems(
				"instagram.story",
				content({ imageKey: "public/articles/a.webp", text: "" }),
			),
		).toEqual([]);
	});

	it("checks text limits, shorter with media on Telegram", () => {
		const text = "x".repeat(2000);
		expect(formatProblems("telegram.post", content({ text }))).toEqual([]);
		expect(
			formatProblems(
				"telegram.post",
				content({ text, imageKey: "public/articles/a.webp" }),
			),
		).toHaveLength(1);
		expect(
			formatProblems("website.note", content({ text: "x".repeat(1001) })),
		).toHaveLength(1);
	});

	it("needs a title for articles and a text for posts", () => {
		expect(
			formatProblems("website.article", content({ title: " " })),
		).toHaveLength(1);
		expect(formatProblems("linkedin.post", content({ text: "" }))).toHaveLength(
			1,
		);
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
		formats: Parameters<typeof marketingService.save>[0]["formats"],
		publishAt: string | null,
		id?: string,
	) => {
		const piece = await marketingService.save(
			{
				scopeId: ensureRootScope(),
				title: "Summer camp",
				body: "Join us at the summer camp!",
				imageKey: null,
				videoKey: "public/marketing/videos/clip.mp4",
				publishAt,
				formats,
			},
			author,
			id,
		);
		if (!id) pieceIds.push(piece.id);
		return piece;
	};

	it("keeps the posts in line with the ticked formats", async () => {
		const piece = await save(
			{ "website.note": null, "linkedin.post": "Own text" },
			null,
		);
		await save(
			{ "website.note": null, "instagram.reel": null },
			null,
			piece.id,
		);
		const saved = await marketingService.getById(piece.id);
		expect(saved?.posts.map((p) => p.format).sort()).toEqual([
			"instagram.reel",
			"website.note",
		]);
	});

	it("sends nothing for drafts or pieces not yet due", async () => {
		const draft = await save({ "website.note": null }, null);
		const later = await save(
			{ "website.note": null },
			new Date(Date.now() + 3_600_000).toISOString(),
		);
		const claimed = await marketingService.claimDue(new Date());
		const ids = claimed.map((p) => p.pieceId);
		expect(ids).not.toContain(draft.id);
		expect(ids).not.toContain(later.id);
	});

	it("publishes a due note on the website and claims each post once", async () => {
		const piece = await save({ "website.note": null }, past);
		await publishDue({ now: new Date() });
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("published");
		expect(post.resultRef).toMatch(/^core:note:/);
		noteIds.push(post.resultRef!.split(":")[2]);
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
		const piece = await save({ "linkedin.post": null }, past);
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
		const piece = await save({ "instagram.reel": "Reel text" }, past);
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
			format: "instagram.reel",
			network: "instagram",
			kind: "reel",
			text: "Reel text",
		});
		expect(body.videoUrl).toMatch(/^https?:\/\/.*clip\.mp4$/);
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("published");
		expect(post.resultUrl).toBe("https://instagram.com/p/abc");
	});

	it("stores n8n's reason when it refuses a post", async () => {
		settings.n8nWebhookUrl = "https://n8n.example.org/webhook/marketing";
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("Video too long", { status: 422 })),
		);
		const piece = await save({ "instagram.story": null }, past);
		await publishDue({ now: new Date() });
		const [post] = (await marketingService.getById(piece.id))?.posts ?? [];
		expect(post.status).toBe("failed");
		expect(post.error).toContain("422");
		expect(post.error).toContain("Video too long");
	});
});
