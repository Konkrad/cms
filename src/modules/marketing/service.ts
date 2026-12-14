import { and, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { db } from "~/core";
import type { FormatId, PostStatus } from "./format-ids";
import {
	type MarketingPiece,
	type MarketingPost,
	marketingPieces,
	marketingPosts,
} from "./schema";

export type PieceWithPosts = MarketingPiece & { posts: MarketingPost[] };

/** What the admin form saves; `formats` maps each ticked format to its own text (null = the piece's). */
export interface PieceInput {
	scopeId: string;
	title: string;
	body: string;
	imageKey: string | null;
	videoKey: string | null;
	publishAt: string | null;
	formats: Partial<Record<FormatId, string | null>>;
}

/** A post being sent, with its piece. */
export type DuePost = MarketingPost & { piece: MarketingPiece };

/** Posts that are out or on their way keep their format: unticking it no longer removes them. */
const LOCKED: readonly PostStatus[] = ["sending", "published", "in_review"];

/** A send that never finished (the server stopped meanwhile) is reported failed after this. */
const STUCK_AFTER_MS = 30 * 60_000;

export const marketingService = {
	/** The most recently changed pieces with their posts. */
	async list({
		search,
		limit,
	}: {
		search: string;
		limit: number;
	}): Promise<PieceWithPosts[]> {
		return db.query.marketingPieces.findMany({
			where: search
				? {
						OR: [
							{ title: { like: `%${search}%` } },
							{ body: { like: `%${search}%` } },
						],
					}
				: undefined,
			with: { posts: true },
			orderBy: { updatedAt: "desc" },
			limit,
		});
	},

	async getById(id: string): Promise<PieceWithPosts | undefined> {
		return db.query.marketingPieces.findFirst({
			where: { id },
			with: { posts: true },
		});
	},

	/**
	 * Creates the piece (no `id`) or changes it, and brings its posts in line with the ticked
	 * formats: new formats are planned, open ones (planned, failed) get the new text, unticked
	 * open ones are removed. Posts already out stay as they are.
	 */
	async save(
		input: PieceInput,
		authorId: string,
		id?: string,
	): Promise<MarketingPiece> {
		const now = new Date().toISOString();
		return db.transaction((tx) => {
			const fields = {
				title: input.title,
				body: input.body,
				imageKey: input.imageKey,
				videoKey: input.videoKey,
				publishAt: input.publishAt,
				updatedAt: now,
			};
			const piece = id
				? tx
						.update(marketingPieces)
						.set(fields)
						.where(eq(marketingPieces.id, id))
						.returning()
						.get()
				: tx
						.insert(marketingPieces)
						.values({
							id: crypto.randomUUID(),
							scopeId: input.scopeId,
							authorId,
							...fields,
						})
						.returning()
						.get();
			if (!piece) throw new Error(`Marketing piece ${id} not found`);

			const existing = tx
				.select()
				.from(marketingPosts)
				.where(eq(marketingPosts.pieceId, piece.id))
				.all();
			for (const post of existing) {
				if (LOCKED.includes(post.status)) continue;
				if (!(post.format in input.formats)) {
					tx.delete(marketingPosts).where(eq(marketingPosts.id, post.id)).run();
				} else {
					tx.update(marketingPosts)
						.set({
							text: input.formats[post.format] ?? null,
							status: "planned",
							error: null,
						})
						.where(eq(marketingPosts.id, post.id))
						.run();
				}
			}
			const have = new Set(existing.map((p) => p.format));
			for (const [format, text] of Object.entries(input.formats)) {
				if (have.has(format as FormatId)) continue;
				tx.insert(marketingPosts)
					.values({
						id: crypto.randomUUID(),
						pieceId: piece.id,
						format: format as FormatId,
						text: text ?? null,
					})
					.run();
			}
			return piece;
		});
	},

	/** Deletes the piece and its posts (what was published stays published). */
	async delete(id: string): Promise<void> {
		await db.delete(marketingPieces).where(eq(marketingPieces.id, id));
	},

	async getPost(id: string): Promise<MarketingPost | undefined> {
		return db.query.marketingPosts.findFirst({ where: { id } });
	},

	/** A failed post is tried again at the next run. */
	async retry(postId: string): Promise<boolean> {
		const rows = await db
			.update(marketingPosts)
			.set({ status: "planned", error: null })
			.where(
				and(eq(marketingPosts.id, postId), eq(marketingPosts.status, "failed")),
			)
			.returning({ id: marketingPosts.id });
		return rows.length > 0;
	},

	/**
	 * Claims the planned posts whose piece is due (`publishAt` ≤ now) by moving them to
	 * `sending`, so a post is sent once even when runs overlap. Sends that never finished are
	 * marked failed first.
	 */
	async claimDue(now: Date): Promise<DuePost[]> {
		await db
			.update(marketingPosts)
			.set({ status: "failed", error: "interrupted" })
			.where(
				and(
					eq(marketingPosts.status, "sending"),
					lte(
						marketingPosts.sentAt,
						new Date(now.getTime() - STUCK_AFTER_MS).toISOString(),
					),
				),
			);
		const due = await db
			.select({ post: marketingPosts, piece: marketingPieces })
			.from(marketingPosts)
			.innerJoin(
				marketingPieces,
				eq(marketingPosts.pieceId, marketingPieces.id),
			)
			.where(
				and(
					eq(marketingPosts.status, "planned"),
					isNotNull(marketingPieces.publishAt),
					lte(marketingPieces.publishAt, now.toISOString()),
				),
			);
		const claimed: DuePost[] = [];
		for (const { post, piece } of due) {
			const rows = await db
				.update(marketingPosts)
				.set({ status: "sending", sentAt: now.toISOString() })
				.where(
					and(
						eq(marketingPosts.id, post.id),
						eq(marketingPosts.status, "planned"),
					),
				)
				.returning();
			if (rows[0]) claimed.push({ ...rows[0], piece });
		}
		return claimed;
	},

	/** Records how a send ended. */
	async finish(
		postId: string,
		result:
			| {
					status: "published" | "in_review";
					resultRef?: string | null;
					resultUrl?: string | null;
			  }
			| { status: "failed"; error: string },
	): Promise<void> {
		await db
			.update(marketingPosts)
			.set(
				result.status === "failed"
					? { status: "failed", error: result.error.slice(0, 1000) }
					: {
							status: result.status,
							resultRef: result.resultRef ?? null,
							resultUrl: result.resultUrl ?? null,
							error: null,
						},
			)
			.where(eq(marketingPosts.id, postId));
	},

	/** The notes and articles the website formats created (`core:note:<id>`, …). */
	async createdContentRefs(refs: string[]): Promise<Set<string>> {
		if (refs.length === 0) return new Set();
		const rows = await db
			.select({ ref: marketingPosts.resultRef })
			.from(marketingPosts)
			.where(inArray(marketingPosts.resultRef, refs));
		return new Set(rows.map((r) => r.ref).filter((r) => r !== null));
	},
};
