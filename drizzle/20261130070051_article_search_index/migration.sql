CREATE TABLE `article_search_index` (
	`article_id` text PRIMARY KEY,
	`source_updated_at` text NOT NULL,
	CONSTRAINT `fk_article_search_index_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE CASCADE
);
