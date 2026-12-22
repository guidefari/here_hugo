CREATE TABLE `bandcamp_plays` (
	`account_id` text NOT NULL,
	`played_at` integer NOT NULL,
	`track_id` text NOT NULL,
	`listened_ms` integer NOT NULL,
	`duration_ms` integer NOT NULL,
	`url` text NOT NULL,
	`art_id` text,
	`collected_at` integer NOT NULL,
	CONSTRAINT `bandcamp_plays_pk` PRIMARY KEY(`account_id`, `track_id`, `played_at`),
	CONSTRAINT "bandcamp_listened" CHECK("listened_ms" > 0),
	CONSTRAINT "bandcamp_duration" CHECK("duration_ms" > 0)
);
