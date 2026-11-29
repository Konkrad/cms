CREATE TABLE `article_search_index` (
	`article_id` text PRIMARY KEY,
	`source_updated_at` text NOT NULL,
	`embedding` blob,
	`embedding_model` text,
	`embedded_at` text,
	CONSTRAINT `fk_article_search_index_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `article_search_index_model_idx` ON `article_search_index` (`embedding_model`);