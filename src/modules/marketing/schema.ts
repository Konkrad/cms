import { type InferSelectModel, sql } from "drizzle-orm";
import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { defineModuleSchema, scopes, users } from "~/core/schema";
import { CHANNEL_IDS, FORMAT_IDS, POST_STATUSES } from "./format-ids";

/**
 * A marketing piece: one thing made in one format (a short video, a story, …) with its title,
 * text, picture and video, sent to several channels. `publishAt` null = a draft; its posts
 * wait until it is set and due. `imageKey` is a public key under `public/articles/` (usable as an article's featured
 * image), `videoKey` a public key under `public/marketing/`.
 */
export const marketingPieces = sqliteTable(
	"marketing_pieces",
	{
		id: text("id").primaryKey(),
		scopeId: text("scope_id")
			.notNull()
			.references(() => scopes.id, { onDelete: "cascade" }),
		format: text("format", { enum: FORMAT_IDS }).notNull(),
		title: text("title").notNull(),
		body: text("body").notNull(),
		imageKey: text("image_key"),
		videoKey: text("video_key"),
		publishAt: text("publish_at"),
		authorId: text("author_id")
			.notNull()
			.references(() => users.id),
		createdAt: text("created_at")
			.notNull()
			.default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
		updatedAt: text("updated_at").notNull(),
	},
	(table) => [index("marketing_pieces_publish_at_idx").on(table.publishAt)],
);

/**
 * The piece on one channel. `text` overrides the piece's text on this channel. `resultRef` is the
 * note or article the website post created (`core:note:<id>`), `resultUrl` the post's link
 * on the network (as the publisher reported it), `error` why the last attempt failed.
 */
export const marketingPosts = sqliteTable(
	"marketing_posts",
	{
		id: text("id").primaryKey(),
		pieceId: text("piece_id")
			.notNull()
			.references(() => marketingPieces.id, { onDelete: "cascade" }),
		channel: text("channel", { enum: CHANNEL_IDS }).notNull(),
		text: text("text"),
		status: text("status", { enum: POST_STATUSES })
			.notNull()
			.default("planned"),
		resultRef: text("result_ref"),
		resultUrl: text("result_url"),
		error: text("error"),
		sentAt: text("sent_at"),
	},
	(table) => [
		uniqueIndex("marketing_posts_piece_channel_idx").on(
			table.pieceId,
			table.channel,
		),
		index("marketing_posts_status_idx").on(table.status),
	],
);

export default defineModuleSchema({
	tables: { marketingPieces, marketingPosts },
	relations: (r) => ({
		marketingPieces: {
			posts: r.many.marketingPosts({
				from: r.marketingPieces.id,
				to: r.marketingPosts.pieceId,
			}),
		},
		marketingPosts: {
			piece: r.one.marketingPieces({
				from: r.marketingPosts.pieceId,
				to: r.marketingPieces.id,
				optional: false,
			}),
		},
	}),
});

export type MarketingPiece = InferSelectModel<typeof marketingPieces>;
export type MarketingPost = InferSelectModel<typeof marketingPosts>;
