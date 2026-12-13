CREATE TABLE `badge_definitions` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`label` text NOT NULL,
	`description` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `user_badges` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`slug` text NOT NULL,
	`label` text NOT NULL,
	`source` text NOT NULL,
	`source_id` text,
	`granted_by` text,
	`granted_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `fk_user_badges_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`),
	CONSTRAINT `fk_user_badges_granted_by_users_id_fk` FOREIGN KEY (`granted_by`) REFERENCES `users`(`id`),
	CONSTRAINT `user_badges_user_id_slug_unique` UNIQUE(`user_id`,`slug`)
);
--> statement-breakpoint
DROP TABLE `tag_definitions`;--> statement-breakpoint
DROP TABLE `user_tags`;