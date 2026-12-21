CREATE TABLE `books` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`authors` text NOT NULL,
	`description` text,
	`cover_url` text,
	`page_count` integer,
	`isbn13` text,
	`open_library_id` text,
	`wikidata_id` text,
	`series_id` integer,
	`series_position` real,
	`shelf` text NOT NULL,
	`added_at` text NOT NULL,
	`started_at` text,
	`finished_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`series_id`) REFERENCES `series`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "books_shelf_check" CHECK("books"."shelf" in ('to_read', 'reading', 'read'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `books_open_library_id_idx` ON `books` (`open_library_id`);--> statement-breakpoint
CREATE INDEX `books_shelf_idx` ON `books` (`shelf`);--> statement-breakpoint
CREATE INDEX `books_series_idx` ON `books` (`series_id`);--> statement-breakpoint
CREATE TABLE `series` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`wikidata_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `series_wikidata_id_idx` ON `series` (`wikidata_id`);--> statement-breakpoint
CREATE INDEX `series_name_key_idx` ON `series` (`name_key`);--> statement-breakpoint
CREATE TABLE `series_volumes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`series_id` integer NOT NULL,
	`position` real NOT NULL,
	`title` text NOT NULL,
	`wikidata_id` text,
	`open_library_id` text,
	FOREIGN KEY (`series_id`) REFERENCES `series`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `series_volumes_series_position_idx` ON `series_volumes` (`series_id`,`position`);