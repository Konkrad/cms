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
