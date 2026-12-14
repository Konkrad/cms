CREATE TABLE `marketing_pieces` (
	`id` text PRIMARY KEY,
	`scope_id` text NOT NULL,
	`format` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`image_key` text,
	`video_key` text,
	`publish_at` text,
	`author_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_marketing_pieces_scope_id_scopes_id_fk` FOREIGN KEY (`scope_id`) REFERENCES `scopes`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_marketing_pieces_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE TABLE `marketing_posts` (
	`id` text PRIMARY KEY,
	`piece_id` text NOT NULL,
	`channel` text NOT NULL,
	`text` text,
	`status` text DEFAULT 'planned' NOT NULL,
	`result_ref` text,
	`result_url` text,
	`error` text,
	`sent_at` text,
	CONSTRAINT `fk_marketing_posts_piece_id_marketing_pieces_id_fk` FOREIGN KEY (`piece_id`) REFERENCES `marketing_pieces`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `marketing_pieces_publish_at_idx` ON `marketing_pieces` (`publish_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `marketing_posts_piece_channel_idx` ON `marketing_posts` (`piece_id`,`channel`);--> statement-breakpoint
CREATE INDEX `marketing_posts_status_idx` ON `marketing_posts` (`status`);