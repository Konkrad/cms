import crypto from "node:crypto";
import { and, count, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { sanitizeBlocks } from "~/core/content/pages.service";
import type { BlockData } from "~/core/content/schema/shared";
import { db } from "~/core/db/connection";
import { NEWSLETTER_BLOCK_TYPES } from "~/core/newsletter/blocks";
import { createBrevoProvider } from "~/core/newsletter/brevo-provider";
import type { NewsletterProvider } from "~/core/newsletter/provider";
import { renderNewsletter } from "~/core/newsletter/render";
import {
	type NewsletterIssue,
	newsletterIssues,
	newsletterSubscriptions,
} from "~/core/newsletter/schema";
import { blocksLinksToRefs } from "~/core/registry/refs";
import { users } from "~/core/users/schema";
import { usersService } from "~/core/users/users.service";
import { env } from "~/env";

let configuredProvider: NewsletterProvider | null | undefined;

/**
 * The configured platform (#40): `NEWSLETTER_PROVIDER` names one (core's `brevo` or an active
 * module's); unset = Brevo when its key and list id are set; otherwise none.
 */
export async function newsletterProvider(): Promise<NewsletterProvider | null> {
	if (configuredProvider !== undefined) return configuredProvider;
	const brevo = () =>
		env.BREVO_API_KEY && env.BREVO_LIST_ID
			? createBrevoProvider({
					apiKey: env.BREVO_API_KEY,
					listId: env.BREVO_LIST_ID,
					apiBaseUrl: env.BREVO_API_URL,
				})
			: null;
	const id = env.NEWSLETTER_PROVIDER ?? "brevo";
	if (id === "brevo") {
		configuredProvider = brevo();
	} else {
		const { activeNewsletterProviders } = await import(
			"~/core/registry/newsletter-providers"
		);
		const def = activeNewsletterProviders.find((p) => p.id === id);
		if (!def) throw new Error(`Unknown NEWSLETTER_PROVIDER: ${id}`);
		configuredProvider = def.create();
	}
	return configuredProvider;
}

/** Tests: replace the platform (null = none); `undefined` goes back to the env's. */
export function setNewsletterProvider(
	provider: NewsletterProvider | null | undefined,
): void {
	configuredProvider = provider;
}

/** Only drafts and failed sends can be changed or sent (again). */
export const isEditable = (issue: Pick<NewsletterIssue, "status">) =>
	issue.status === "draft" || issue.status === "failed";

export class NewsletterStateError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "NewsletterStateError";
	}
}

/** Newsletter blocks only; strings cleaned like page content, site paths stored as references. */
async function cleanContent(
	content: readonly BlockData[],
): Promise<BlockData[]> {
	const known = content
		.filter((b) => NEWSLETTER_BLOCK_TYPES.has(b.componentType))
		.map((b, order) => ({
			id: String(b.id),
			componentType: b.componentType,
			order,
			data: b.data && typeof b.data === "object" ? b.data : {},
		}));
	return sanitizeBlocks(await blocksLinksToRefs(known));
}

const SYNC_BATCH = 100;

export const newsletterService = {
	async enabled(): Promise<boolean> {
		return (await newsletterProvider()) !== null;
	},

	// ── Subscriptions ─────────────────────────────────────────────────────────────────────

	async isSubscribed(userId: string): Promise<boolean> {
		const row = await db.query.newsletterSubscriptions.findFirst({
			where: { userId },
		});
		return row?.subscribed ?? false;
	},

	/** Opt in or out; the platform learns it on the next `newsletter` schedule run. */
	async setSubscribed(userId: string, subscribed: boolean): Promise<void> {
		const changedAt = new Date().toISOString();
		await db
			.insert(newsletterSubscriptions)
			.values({ userId, subscribed, changedAt, syncedAt: null })
			.onConflictDoUpdate({
				target: newsletterSubscriptions.userId,
				set: { subscribed, changedAt, syncedAt: null, syncError: null },
			});
	},

	async subscriberCount(): Promise<number> {
		const [row] = await db
			.select({ n: count() })
			.from(newsletterSubscriptions)
			.where(eq(newsletterSubscriptions.subscribed, true));
		return row?.n ?? 0;
	},

	/**
	 * Pushes changed subscriptions to the platform, oldest first. A failure is kept on the row
	 * (retried next run) and does not stop the others. Returns how many were synced.
	 */
	async syncPending(provider: NewsletterProvider): Promise<number> {
		const rows = await db
			.select({
				userId: newsletterSubscriptions.userId,
				subscribed: newsletterSubscriptions.subscribed,
				changedAt: newsletterSubscriptions.changedAt,
				name: users.name,
				familyName: users.familyName,
			})
			.from(newsletterSubscriptions)
			.innerJoin(users, eq(users.id, newsletterSubscriptions.userId))
			.where(
				or(
					isNull(newsletterSubscriptions.syncedAt),
					lt(
						newsletterSubscriptions.syncedAt,
						newsletterSubscriptions.changedAt,
					),
				),
			)
			.orderBy(newsletterSubscriptions.changedAt)
			.limit(SYNC_BATCH);
		if (!rows.length) return 0;
		const emails = await usersService.getEmailsByIds(rows.map((r) => r.userId));
		let synced = 0;
		for (const row of rows) {
			const email = emails.get(row.userId);
			let syncError: string | null = null;
			if (email) {
				try {
					await provider.syncContact(
						{
							email,
							firstName: row.name ?? "",
							lastName: row.familyName ?? "",
						},
						row.subscribed,
					);
				} catch (error) {
					syncError = error instanceof Error ? error.message : String(error);
				}
			}
			// Only marks the change it pushed: a newer change made meanwhile stays pending.
			await db
				.update(newsletterSubscriptions)
				.set(
					syncError
						? { syncError }
						: { syncedAt: new Date().toISOString(), syncError: null },
				)
				.where(
					and(
						eq(newsletterSubscriptions.userId, row.userId),
						eq(newsletterSubscriptions.changedAt, row.changedAt),
					),
				);
			if (!syncError) synced++;
		}
		return synced;
	},

	// ── Issues ─────────────────────────────────────────────────────────────────────────────

	async list(): Promise<NewsletterIssue[]> {
		return db
			.select()
			.from(newsletterIssues)
			.orderBy(desc(newsletterIssues.createdAt));
	},

	async get(id: string): Promise<NewsletterIssue | undefined> {
		return db.query.newsletterIssues.findFirst({ where: { id } });
	},

	async create(input: {
		subject: string;
		createdBy: string;
	}): Promise<NewsletterIssue> {
		const now = new Date().toISOString();
		const [row] = await db
			.insert(newsletterIssues)
			.values({
				id: crypto.randomUUID(),
				subject: input.subject.trim(),
				createdBy: input.createdBy,
				createdAt: now,
				updatedAt: now,
			})
			.returning();
		return row;
	},

	async update(
		id: string,
		input: { subject?: string; preheader?: string; content?: BlockData[] },
	): Promise<void> {
		const issue = await this.get(id);
		if (!issue) throw new NewsletterStateError("Not found");
		if (!isEditable(issue)) throw new NewsletterStateError("Already sent");
		await db
			.update(newsletterIssues)
			.set({
				...(input.subject !== undefined && { subject: input.subject.trim() }),
				...(input.preheader !== undefined && {
					preheader: input.preheader.trim(),
				}),
				...(input.content !== undefined && {
					content: await cleanContent(input.content),
				}),
				updatedAt: new Date().toISOString(),
			})
			.where(eq(newsletterIssues.id, id));
	},

	/** A copy as a new draft (the next issue often starts from the last one). */
	async duplicate(id: string, createdBy: string): Promise<NewsletterIssue> {
		const issue = await this.get(id);
		if (!issue) throw new NewsletterStateError("Not found");
		const copy = await this.create({ subject: issue.subject, createdBy });
		await this.update(copy.id, {
			preheader: issue.preheader,
			content: issue.content,
		});
		return copy;
	},

	async remove(id: string): Promise<void> {
		const issue = await this.get(id);
		if (!issue) return;
		if (!isEditable(issue)) throw new NewsletterStateError("Already sent");
		await db.delete(newsletterIssues).where(eq(newsletterIssues.id, id));
	},

	/** "Send": the next `newsletter` schedule run hands it to the platform. */
	async queue(id: string): Promise<void> {
		if (!(await this.enabled()))
			throw new NewsletterStateError("No newsletter platform configured");
		const issue = await this.get(id);
		if (!issue) throw new NewsletterStateError("Not found");
		if (!isEditable(issue)) throw new NewsletterStateError("Already sent");
		if (!issue.content.length)
			throw new NewsletterStateError("The newsletter is empty");
		await db
			.update(newsletterIssues)
			.set({
				status: "queued",
				error: null,
				queuedAt: new Date().toISOString(),
			})
			.where(
				and(
					eq(newsletterIssues.id, id),
					inArray(newsletterIssues.status, ["draft", "failed"]),
				),
			);
	},

	/** HTML preview of an issue as subscribers will get it (no unsubscribe merge tag). */
	async preview(
		issue: Pick<NewsletterIssue, "subject" | "preheader" | "content">,
	) {
		return (await renderNewsletter(issue, null)).html;
	},

	/**
	 * The `newsletter` schedule: syncs subscriptions first (so new subscribers get the issue),
	 * then sends each queued issue as a campaign. A failed send marks the issue failed with
	 * the platform's message; an admin sends it again. Never retried on its own, so a
	 * platform that did send despite an error never sends twice.
	 */
	async processQueue(): Promise<void> {
		const provider = await newsletterProvider();
		if (!provider) return;
		await this.syncPending(provider);
		const queued = await db
			.select()
			.from(newsletterIssues)
			.where(eq(newsletterIssues.status, "queued"))
			.orderBy(newsletterIssues.queuedAt);
		for (const issue of queued) {
			// Claim it first: a second instance running the same tick skips it.
			const claimed = await db
				.update(newsletterIssues)
				.set({ status: "failed", error: "Sending" })
				.where(
					and(
						eq(newsletterIssues.id, issue.id),
						eq(newsletterIssues.status, "queued"),
					),
				)
				.returning({ id: newsletterIssues.id });
			if (!claimed.length) continue;
			try {
				const { html } = await renderNewsletter(issue, provider.unsubscribeUrl);
				const { ref } = await provider.sendCampaign({
					name: `${issue.subject} (${issue.id.slice(0, 8)})`,
					subject: issue.subject,
					preheader: issue.preheader,
					html,
					senderEmail: env.NEWSLETTER_SENDER_EMAIL,
					senderName: env.NEWSLETTER_SENDER_NAME,
				});
				await db
					.update(newsletterIssues)
					.set({
						status: "sent",
						error: null,
						provider: provider.id,
						providerRef: ref,
						sentAt: new Date().toISOString(),
					})
					.where(eq(newsletterIssues.id, issue.id));
			} catch (error) {
				await db
					.update(newsletterIssues)
					.set({
						status: "failed",
						error: error instanceof Error ? error.message : String(error),
					})
					.where(eq(newsletterIssues.id, issue.id));
			}
		}
	},
};
