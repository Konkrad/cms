CREATE TABLE `event_team_invites` (
	`id` text PRIMARY KEY,
	`event_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`product_id` text,
	`token_hash` text NOT NULL UNIQUE,
	`invited_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`expires_at` text NOT NULL,
	CONSTRAINT `fk_event_team_invites_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_team_invites_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_event_team_invites_invited_by_users_id_fk` FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON DELETE SET NULL,
	CONSTRAINT `event_team_invites_event_email` UNIQUE(`event_id`,`email`)
);
