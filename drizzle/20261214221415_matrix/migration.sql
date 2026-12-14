CREATE TABLE `matrix_invites` (
	`scope_id` text NOT NULL,
	`user_id` text NOT NULL,
	`matrix_id` text NOT NULL,
	`invited_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `matrix_invites_pk` PRIMARY KEY(`scope_id`, `user_id`),
	CONSTRAINT `fk_matrix_invites_scope_id_scopes_id_fk` FOREIGN KEY (`scope_id`) REFERENCES `scopes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `matrix_rooms` (
	`scope_id` text PRIMARY KEY,
	`room_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `fk_matrix_rooms_scope_id_scopes_id_fk` FOREIGN KEY (`scope_id`) REFERENCES `scopes`(`id`) ON DELETE CASCADE
);
