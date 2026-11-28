CREATE TABLE `event_attendance` (
	`id` text PRIMARY KEY,
	`event_id` text NOT NULL,
	`user_id` text,
	`ticket_participant_id` text,
	`source` text NOT NULL,
	`marked_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `fk_event_attendance_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_attendance_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_attendance_ticket_participant_id_ticket_participants_id_fk` FOREIGN KEY (`ticket_participant_id`) REFERENCES `ticket_participants`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_attendance_marked_by_users_id_fk` FOREIGN KEY (`marked_by`) REFERENCES `users`(`id`) ON DELETE SET NULL,
	CONSTRAINT `event_attendance_event_id_user_id_unique` UNIQUE(`event_id`,`user_id`),
	CONSTRAINT `event_attendance_event_id_ticket_participant_id_unique` UNIQUE(`event_id`,`ticket_participant_id`)
);
--> statement-breakpoint
CREATE TABLE `event_join_links` (
	`id` text PRIMARY KEY,
	`token` text NOT NULL UNIQUE,
	`event_id` text NOT NULL,
	`user_id` text,
	`ticket_participant_id` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `fk_event_join_links_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_join_links_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_join_links_ticket_participant_id_ticket_participants_id_fk` FOREIGN KEY (`ticket_participant_id`) REFERENCES `ticket_participants`(`id`) ON DELETE CASCADE,
	CONSTRAINT `event_join_links_event_id_user_id_unique` UNIQUE(`event_id`,`user_id`),
	CONSTRAINT `event_join_links_event_id_ticket_participant_id_unique` UNIQUE(`event_id`,`ticket_participant_id`)
);
--> statement-breakpoint
CREATE TABLE `event_organizers` (
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`added_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `event_organizers_pk` PRIMARY KEY(`event_id`, `user_id`),
	CONSTRAINT `fk_event_organizers_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_organizers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_event_organizers_added_by_users_id_fk` FOREIGN KEY (`added_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `event_attendance_event_idx` ON `event_attendance` (`event_id`);