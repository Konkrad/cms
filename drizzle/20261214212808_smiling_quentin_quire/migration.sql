CREATE TABLE `payment_refunds` (
	`id` text PRIMARY KEY,
	`payment_id` text NOT NULL,
	`amount` integer NOT NULL,
	`kept_fee` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'requested' NOT NULL,
	`provider_refund_id` text,
	`data` text,
	`requested_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`done_at` text,
	CONSTRAINT `fk_payment_refunds_payment_id_payments_id_fk` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_payment_refunds_requested_by_users_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE TABLE `membership_subscriptions` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`tier` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`payment_id` text UNIQUE,
	`amount` integer NOT NULL,
	`interval` text NOT NULL,
	`raised_tier` integer DEFAULT false NOT NULL,
	`previous_tier` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`started_at` text,
	`ended_at` text,
	CONSTRAINT `fk_membership_subscriptions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_membership_subscriptions_payment_id_payments_id_fk` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`)
);
--> statement-breakpoint
ALTER TABLE `payments` ADD `refunded_amount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `payments` ADD `cancel_at` text;--> statement-breakpoint
ALTER TABLE `transaction_items` ADD `refunded_quantity` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `transactions` ADD `refunded_amount` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `transactions` ADD `refund_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
CREATE INDEX `payment_refunds_payment_idx` ON `payment_refunds` (`payment_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_refunds_provider_unique` ON `payment_refunds` (`provider_refund_id`);--> statement-breakpoint
CREATE INDEX `membership_subscriptions_user_idx` ON `membership_subscriptions` (`user_id`,`status`);