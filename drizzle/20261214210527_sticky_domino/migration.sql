ALTER TABLE `articles` ADD `slug` text;--> statement-breakpoint
CREATE UNIQUE INDEX `articles_scope_slug_idx` ON `articles` (`scope_id`,`slug`);