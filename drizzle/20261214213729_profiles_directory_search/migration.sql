CREATE TABLE `profile_value_sources` (
	`result_id` text PRIMARY KEY,
	`result_at` text NOT NULL,
	`form_updated_at` text NOT NULL,
	CONSTRAINT `fk_profile_value_sources_result_id_form_results_id_fk` FOREIGN KEY (`result_id`) REFERENCES `form_results`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `profile_values` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`form_id` text NOT NULL,
	`result_id` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`label` text NOT NULL,
	`question` text NOT NULL,
	`visibility` text NOT NULL,
	`position` integer NOT NULL,
	`answered_at` text NOT NULL,
	`current` integer DEFAULT false NOT NULL,
	CONSTRAINT `fk_profile_values_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_profile_values_form_id_forms_id_fk` FOREIGN KEY (`form_id`) REFERENCES `forms`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_profile_values_result_id_form_results_id_fk` FOREIGN KEY (`result_id`) REFERENCES `form_results`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `note_search_index` (
	`note_id` text PRIMARY KEY,
	`source_updated_at` text NOT NULL,
	CONSTRAINT `fk_note_search_index_note_id_notes_id_fk` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `person_search_index` (
	`user_id` text PRIMARY KEY,
	`text` text NOT NULL,
	CONSTRAINT `fk_person_search_index_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `qualification_types` ADD `findable_by_members` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `profile_values_user_idx` ON `profile_values` (`user_id`,`key`);--> statement-breakpoint
CREATE INDEX `profile_values_key_idx` ON `profile_values` (`key`,`current`,`value`);--> statement-breakpoint
CREATE INDEX `profile_values_result_idx` ON `profile_values` (`result_id`);