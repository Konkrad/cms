import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { createBrevoProvider } from "~/core/newsletter/brevo-provider";
import {
	newsletterService,
	setNewsletterProvider,
} from "~/core/newsletter/newsletter.service";
import type {
	NewsletterCampaign,
	NewsletterContact,
	NewsletterProvider,
} from "~/core/newsletter/provider";
import { NewsletterProviderError } from "~/core/newsletter/provider";
import {
	newsletterBlockViews,
	renderNewsletter,
} from "~/core/newsletter/render";
import { createTestUser, ensureRootScope, openDb } from "./helpers";

/** A platform that records what it was asked to do. */
function fakeProvider(fail?: { send?: string; sync?: string }) {
	const synced: Array<{ contact: NewsletterContact; subscribed: boolean }> = [];
	const sent: NewsletterCampaign[] = [];
	const provider: NewsletterProvider = {
		id: "fake",
		unsubscribeUrl: "{{ unsubscribe }}",
		async syncContact(contact, subscribed) {
			if (fail?.sync) throw new NewsletterProviderError(fail.sync);
			synced.push({ contact, subscribed });
		},
		async sendCampaign(campaign) {
			if (fail?.send) throw new NewsletterProviderError(fail.send);
			sent.push(campaign);
			return { ref: `c-${sent.length}` };
		},
	};
	return { provider, synced, sent };
}

const user = createTestUser({ name: "Ada", familyName: "Lovelace" });
const issueIds: string[] = [];
const articleIds: string[] = [];

afterEach(() => setNewsletterProvider(undefined));
afterAll(() => {
	const db = openDb();
	for (const id of issueIds)
		db.prepare("DELETE FROM newsletter_issues WHERE id = ?").run(id);
	for (const id of articleIds)
		db.prepare("DELETE FROM articles WHERE id = ?").run(id);
	db.prepare("DELETE FROM newsletter_subscriptions WHERE user_id = ?").run(
		user.userId,
	);
	db.close();
	user.cleanup();
});

async function issue(subject = "Spring news") {
	const row = await newsletterService.create({
		subject,
		createdBy: user.userId,
	});
	issueIds.push(row.id);
	return row;
}

function insertArticle(title: string, visibility: string, published: boolean) {
	const id = crypto.randomUUID();
	const db = openDb();
	db.prepare(
		"INSERT INTO articles (id, scope_id, title, body, visibility, author_id, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
	).run(
		id,
		ensureRootScope(),
		title,
		"<p>We planted <strong>trees</strong> all weekend.</p>",
		visibility,
		user.userId,
		published ? new Date().toISOString() : null,
		new Date().toISOString(),
	);
	db.close();
	articleIds.push(id);
	return id;
}

const block = (
	componentType: string,
	data: Record<string, unknown>,
	order = 0,
) => ({ id: `b-${componentType}-${order}`, componentType, order, data });

describe("newsletter subscriptions", () => {
	it("are opt-in and pushed to the platform once per change", async () => {
		const { provider, synced } = fakeProvider();
		setNewsletterProvider(provider);
		expect(await newsletterService.isSubscribed(user.userId)).toBe(false);

		await newsletterService.setSubscribed(user.userId, true);
		expect(await newsletterService.isSubscribed(user.userId)).toBe(true);
		await newsletterService.syncPending(provider);
		const mine = () =>
			synced.filter((s) => s.contact.email.includes(user.userId));
		expect(mine()).toEqual([
			{
				contact: {
					email: `test-${user.userId}@example.com`,
					firstName: "Ada",
					lastName: "Lovelace",
				},
				subscribed: true,
			},
		]);

		// Nothing changed: nothing is pushed again.
		await newsletterService.syncPending(provider);
		expect(mine()).toHaveLength(1);

		await newsletterService.setSubscribed(user.userId, false);
		await newsletterService.syncPending(provider);
		expect(mine().map((s) => s.subscribed)).toEqual([true, false]);
	});

	it("keeps a refused change pending for the next run", async () => {
		await newsletterService.setSubscribed(user.userId, true);
		const failing = fakeProvider({ sync: "Brevo down" });
		expect(await newsletterService.syncPending(failing.provider)).toBe(0);
		const ok = fakeProvider();
		await newsletterService.syncPending(ok.provider);
		expect(
			ok.synced.filter((s) => s.contact.email.includes(user.userId)),
		).toHaveLength(1);
	});
});

describe("newsletter email", () => {
	it("turns blocks into email parts with full URLs, skipping empty ones", async () => {
		const views = await newsletterBlockViews([
			block("NewsletterText", { text: "First.\n\nSecond line" }, 1),
			block("NewsletterHeading", { text: "Hello", size: "medium" }, 0),
			block("NewsletterButton", { label: "Join", href: "/events" }, 2),
			block("NewsletterButton", { label: "", href: "/x" }, 3),
			block("NewsletterImage", { src: "", alt: "none" }, 4),
			block("NewsletterSpacer", { height: 999 }, 5),
			block("NewsletterDivider", {}, 6),
			block("SomethingElse", { text: "ignored" }, 7),
		]);
		expect(views).toEqual([
			{ type: "heading", text: "Hello", size: "medium" },
			{ type: "text", paragraphs: ["First.", "Second line"] },
			{
				type: "button",
				label: "Join",
				href: expect.stringMatching(/^https?:\/\/[^/]+\/events$/),
			},
			{ type: "spacer", height: 120 },
			{ type: "divider" },
		]);
	});

	it("shows only public, published articles", async () => {
		const shown = insertArticle("Tree day", "public", true);
		const hidden = insertArticle("Members only", "members", true);
		const draft = insertArticle("Draft", "public", false);
		const views = await newsletterBlockViews(
			[shown, hidden, draft].map((id, i) =>
				block("NewsletterArticle", { link: `ref:core:article:${id}` }, i),
			),
		);
		expect(views).toHaveLength(1);
		expect(views[0]).toMatchObject({
			type: "article",
			title: "Tree day",
			excerpt: "We planted trees all weekend.",
			href: expect.stringMatching(/^https?:\/\/.+\/articles\//),
		});
	});

	it("renders HTML with the preheader and the platform's unsubscribe link", async () => {
		const { html, text } = await renderNewsletter(
			{
				subject: "Spring news",
				preheader: "Trees, events and more",
				content: [block("NewsletterHeading", { text: "Hello <b>all</b>" })],
			},
			"{{ unsubscribe }}",
		);
		expect(html).toContain("Trees, events and more");
		expect(html).toContain("Hello &lt;b&gt;all&lt;/b&gt;");
		expect(html).toContain('href="{{ unsubscribe }}"');
		expect(text.toLowerCase()).toContain("hello <b>all</b>");
	});
});

describe("newsletter issues", () => {
	it("keeps only newsletter blocks and stores site links as references", async () => {
		const row = await issue();
		await newsletterService.update(row.id, {
			content: [
				block("NewsletterButton", { label: "Go", href: "javascript:alert(1)" }),
				block("TextBlock", { content: "<p>page block</p>" }, 1),
			],
		});
		const saved = await newsletterService.get(row.id);
		expect(saved?.content).toEqual([
			{
				id: "b-NewsletterButton-0",
				componentType: "NewsletterButton",
				order: 0,
				data: { label: "Go", href: "" },
			},
		]);
	});

	it("cannot be sent without a platform or while empty", async () => {
		setNewsletterProvider(null);
		const row = await issue();
		await expect(newsletterService.queue(row.id)).rejects.toThrow(
			/No newsletter platform/,
		);
		setNewsletterProvider(fakeProvider().provider);
		await expect(newsletterService.queue(row.id)).rejects.toThrow(/empty/);
	});

	it("is sent once as a campaign, then locked", async () => {
		const { provider, sent } = fakeProvider();
		setNewsletterProvider(provider);
		const row = await issue("Summer news");
		await newsletterService.update(row.id, {
			preheader: "Sun",
			content: [block("NewsletterHeading", { text: "Summer" })],
		});
		await newsletterService.queue(row.id);
		expect((await newsletterService.get(row.id))?.status).toBe("queued");

		await newsletterService.processQueue();
		await newsletterService.processQueue();
		const mine = sent.filter((c) => c.subject === "Summer news");
		expect(mine).toHaveLength(1);
		expect(mine[0]).toMatchObject({ preheader: "Sun" });
		expect(mine[0].html).toContain("{{ unsubscribe }}");

		const done = await newsletterService.get(row.id);
		expect(done).toMatchObject({
			status: "sent",
			provider: "fake",
			error: null,
		});
		expect(done?.providerRef).toMatch(/^c-/);
		await expect(
			newsletterService.update(row.id, { subject: "Changed" }),
		).rejects.toThrow(/Already sent/);
		await expect(newsletterService.remove(row.id)).rejects.toThrow(
			/Already sent/,
		);

		const copy = await newsletterService.duplicate(row.id, user.userId);
		issueIds.push(copy.id);
		expect(await newsletterService.get(copy.id)).toMatchObject({
			status: "draft",
			subject: "Summer news",
			preheader: "Sun",
		});
	});

	it("shows the platform's refusal and is not retried on its own", async () => {
		const failing = fakeProvider({ send: "Sender not verified" });
		setNewsletterProvider(failing.provider);
		const row = await issue("Autumn news");
		await newsletterService.update(row.id, {
			content: [block("NewsletterDivider", {})],
		});
		await newsletterService.queue(row.id);
		await newsletterService.processQueue();
		expect(await newsletterService.get(row.id)).toMatchObject({
			status: "failed",
			error: "Sender not verified",
		});

		const ok = fakeProvider();
		setNewsletterProvider(ok.provider);
		await newsletterService.processQueue();
		expect(ok.sent.filter((c) => c.subject === "Autumn news")).toHaveLength(0);
		await newsletterService.queue(row.id);
		await newsletterService.processQueue();
		expect((await newsletterService.get(row.id))?.status).toBe("sent");
	});
});

describe("Brevo platform", () => {
	afterEach(() => vi.unstubAllGlobals());

	function stubFetch(responses: Array<{ status: number; body?: unknown }>) {
		const calls: Array<{ url: string; init: RequestInit }> = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) => {
				calls.push({ url, init });
				const r = responses.shift() ?? { status: 204 };
				return new Response(
					r.body === undefined ? null : JSON.stringify(r.body),
					{ status: r.status },
				);
			}),
		);
		return calls;
	}

	const brevo = () =>
		createBrevoProvider({
			apiKey: "key",
			listId: 7,
			apiBaseUrl: "https://brevo.test/v3",
		});

	it("adds a subscriber to the list and takes them off it", async () => {
		const calls = stubFetch([
			{ status: 201, body: { id: 1 } },
			{ status: 201 },
		]);
		const contact = { email: "a@example.com", firstName: "A", lastName: "B" };
		await brevo().syncContact(contact, true);
		await brevo().syncContact(contact, false);
		expect(calls.map((c) => [c.init.method, c.url])).toEqual([
			["POST", "https://brevo.test/v3/contacts"],
			["POST", "https://brevo.test/v3/contacts/lists/7/contacts/remove"],
		]);
		expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
			email: "a@example.com",
			listIds: [7],
			updateEnabled: true,
			emailBlacklisted: false,
		});
		expect((calls[0].init.headers as Record<string, string>)["api-key"]).toBe(
			"key",
		);
	});

	it("treats removing someone not on the list as done", async () => {
		stubFetch([{ status: 400, body: { message: "Contact not in list" } }]);
		await expect(
			brevo().syncContact(
				{ email: "x@example.com", firstName: "", lastName: "" },
				false,
			),
		).resolves.toBeUndefined();
	});

	it("creates a campaign to the list and sends it now", async () => {
		const calls = stubFetch([
			{ status: 201, body: { id: 42 } },
			{ status: 204 },
		]);
		const result = await brevo().sendCampaign({
			name: "N",
			subject: "S",
			preheader: "P",
			html: "<html>hi {{ unsubscribe }}</html>",
			senderEmail: "news@example.com",
			senderName: "Club",
		});
		expect(result).toEqual({ ref: "42" });
		expect(calls[1].url).toBe(
			"https://brevo.test/v3/emailCampaigns/42/sendNow",
		);
		expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
			subject: "S",
			previewText: "P",
			sender: { name: "Club", email: "news@example.com" },
			recipients: { listIds: [7] },
		});
	});

	it("reports Brevo's error message", async () => {
		stubFetch([{ status: 400, body: { message: "Sender is invalid" } }]);
		await expect(
			brevo().sendCampaign({
				name: "N",
				subject: "S",
				preheader: "",
				html: "<html>hello there</html>",
				senderEmail: "x@example.com",
				senderName: "X",
			}),
		).rejects.toThrow(/Sender is invalid/);
	});
});
