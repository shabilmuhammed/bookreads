ALTER TABLE `books` ADD `cover_source` text;--> statement-breakpoint
ALTER TABLE `books` ADD `google_books_id` text;--> statement-breakpoint
ALTER TABLE `books` ADD `cover_checked_at` text;--> statement-breakpoint
UPDATE `books` SET `cover_source` = CASE WHEN `cover_url` LIKE 'https://covers.openlibrary.org/%' THEN 'openlibrary' ELSE 'manual' END WHERE `cover_url` IS NOT NULL;
