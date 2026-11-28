CREATE TABLE `event_applications` (
	`id` text PRIMARY KEY,
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'in_review' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`decided_at` text,
	CONSTRAINT `fk_event_applications_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_applications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `events` ADD `signup_type` text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `external_url` text;--> statement-breakpoint
ALTER TABLE `events` ADD `application_deadline` text;--> statement-breakpoint
ALTER TABLE `events` ADD `application_form_id` text REFERENCES forms(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `event_applications_event_user_unique` ON `event_applications` (`event_id`,`user_id`);