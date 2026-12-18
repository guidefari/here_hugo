CREATE TABLE `library_entries` (
	`account_id` text NOT NULL,
	`service` text NOT NULL,
	`kind` text NOT NULL,
	`entry_id` text NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`album` text NOT NULL,
	`url` text,
	CONSTRAINT `library_entries_pk` PRIMARY KEY(`account_id`, `service`, `kind`, `entry_id`)
);
--> statement-breakpoint
CREATE TABLE `saved_tracks` (
	`account_id` text NOT NULL,
	`track_id` text NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`album` text NOT NULL,
	`saved_at` integer NOT NULL,
	CONSTRAINT `saved_tracks_pk` PRIMARY KEY(`account_id`, `track_id`)
);
--> statement-breakpoint
CREATE INDEX `saved_tracks_page` ON `saved_tracks` (`account_id`,`saved_at`,`track_id`);