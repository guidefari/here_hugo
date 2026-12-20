CREATE TABLE IF NOT EXISTS `listening_observations` (
	`source` text NOT NULL,
	`observed_at` integer NOT NULL,
	`checked_at` integer NOT NULL,
	`reason` text NOT NULL,
	`added_count` integer,
	`songs` text NOT NULL,
	CONSTRAINT `listening_observations_pk` PRIMARY KEY(`source`, `observed_at`),
	CONSTRAINT "observation_time" CHECK("checked_at" >= "observed_at"),
	CONSTRAINT "observation_reason" CHECK("reason" in ('baseline', 'advanced', 'gap', 'uncertain')),
	CONSTRAINT "observation_count" CHECK("added_count" > 0),
	CONSTRAINT "observation_songs" CHECK(json_valid("songs"))
);
