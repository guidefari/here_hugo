CREATE TABLE `history_sync` (
	`source` text PRIMARY KEY NOT NULL,
	`account_id` text,
	`checkpoint_at` integer,
	`started_at` integer,
	`last_success_at` integer,
	`last_failure_at` integer,
	`failure_kind` text,
	`lease_id` text,
	`lease_until` integer DEFAULT 0 NOT NULL,
	`coverage_warning_at` integer
);
--> statement-breakpoint
CREATE TABLE `listening_plays` (
	`account_id` text NOT NULL,
	`played_at` integer NOT NULL,
	`uri` text NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`album` text NOT NULL,
	`collected_at` integer NOT NULL,
	PRIMARY KEY(`account_id`, `played_at`, `uri`)
);
