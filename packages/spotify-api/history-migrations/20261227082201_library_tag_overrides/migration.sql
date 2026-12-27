CREATE TABLE `library_tag_overrides` (
	`subject_key` text PRIMARY KEY,
	`tags` text,
	`revision` integer NOT NULL
);
