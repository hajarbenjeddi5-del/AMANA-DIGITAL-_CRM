ALTER TABLE `tasks` ADD `created_at` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `last_activity` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `joined_at` integer;--> statement-breakpoint
UPDATE `tasks` SET `created_at` = COALESCE(`completed_at`, CAST(strftime('%s','now') AS integer) * 1000) WHERE `created_at` IS NULL;--> statement-breakpoint
UPDATE `users` SET `joined_at` = COALESCE(`last_login`, CAST(strftime('%s','now') AS integer) * 1000) WHERE `joined_at` IS NULL;
