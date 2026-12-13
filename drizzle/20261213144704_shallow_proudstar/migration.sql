CREATE TABLE `user_updates` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`notification_id` text NOT NULL,
	`data` text NOT NULL,
	`created_at` text NOT NULL,
	`read_at` text,
	CONSTRAINT `fk_user_updates_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `user_updates_user_idx` ON `user_updates` (`user_id`,`created_at`);