ALTER TABLE `event_organizers` ADD `role` text DEFAULT 'organiser' NOT NULL;--> statement-breakpoint
ALTER TABLE `event_organizers` ADD `ticket_id` text REFERENCES tickets(id) ON DELETE SET NULL;