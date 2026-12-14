CREATE TABLE `newsletter_issues` (
	`id` text PRIMARY KEY,
	`subject` text NOT NULL,
	`preheader` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`provider` text,
	`provider_ref` text,
	`error` text,
	`created_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`queued_at` text,
	`sent_at` text,
	CONSTRAINT `fk_newsletter_issues_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `newsletter_subscriptions` (
	`user_id` text PRIMARY KEY,
	`subscribed` integer NOT NULL,
	`changed_at` text NOT NULL,
	`synced_at` text,
	`sync_error` text,
	CONSTRAINT `fk_newsletter_subscriptions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
