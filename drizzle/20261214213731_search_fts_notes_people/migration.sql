-- Word indexes of notes and profiles for the search (src/core/search, #149), like
-- `articles_fts`: FTS5 virtual tables cannot be modelled in the Drizzle schema, so they are
-- created here; the search index service keeps them in sync. `people_fts` holds only members
-- with a membership tier: their name and the profile values marked for members.
CREATE VIRTUAL TABLE `notes_fts` USING fts5(
	`note_id` UNINDEXED,
	`body`,
	tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE VIRTUAL TABLE `people_fts` USING fts5(
	`user_id` UNINDEXED,
	`name`,
	`profile`,
	tokenize = 'unicode61 remove_diacritics 2'
);
