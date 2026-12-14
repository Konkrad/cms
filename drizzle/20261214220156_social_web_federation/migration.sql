CREATE TABLE `social_web_announced` (
	`item_key` text PRIMARY KEY,
	`announced_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `social_web_followers` (
	`actor_id` text PRIMARY KEY,
	`inbox` text NOT NULL,
	`shared_inbox` text,
	`handle` text,
	`followed_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `social_web_keys` (
	`id` text PRIMARY KEY,
	`rsa_private` text NOT NULL,
	`rsa_public` text NOT NULL,
	`ed25519_private` text NOT NULL,
	`ed25519_public` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `social_web_kv` (
	`key` text PRIMARY KEY,
	`value` text,
	`expires_at` text
);
--> statement-breakpoint
CREATE TABLE `social_web_queue` (
	`id` text PRIMARY KEY,
	`message` text NOT NULL,
	`deliver_after` text NOT NULL,
	`failures` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `social_web_kv_expires_idx` ON `social_web_kv` (`expires_at`);--> statement-breakpoint
CREATE INDEX `social_web_queue_due_idx` ON `social_web_queue` (`deliver_after`);