-- Word index of articles for the search (src/core/search): one row per article with its
-- title and plain text. FTS5 virtual tables cannot be modelled in the Drizzle schema, so this
-- table is created here; the search index service keeps it in sync with the articles.
CREATE VIRTUAL TABLE `articles_fts` USING fts5(
	`article_id` UNINDEXED,
	`title`,
	`body`,
	tokenize = 'unicode61 remove_diacritics 2'
);
