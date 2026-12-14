CREATE TABLE `manual_redirects` (
	`from_path` text PRIMARY KEY,
	`target` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
