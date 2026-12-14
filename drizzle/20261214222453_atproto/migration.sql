CREATE TABLE `atproto_records` (
	`type` text NOT NULL,
	`item_id` text NOT NULL,
	`rkey` text NOT NULL,
	`uri` text NOT NULL,
	`version` text NOT NULL,
	`synced_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT `atproto_records_pk` PRIMARY KEY(`type`, `item_id`)
);
