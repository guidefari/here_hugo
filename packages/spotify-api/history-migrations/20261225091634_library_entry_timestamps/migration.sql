ALTER TABLE `library_entries` ADD `saved_at` integer;--> statement-breakpoint
ALTER TABLE `library_entries` ADD `seen_at` integer;--> statement-breakpoint
CREATE INDEX `library_entries_dated` ON `library_entries` (`account_id`,`saved_at`,`seen_at`);