ALTER TABLE `messages` ADD `recipient_id` integer REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `messages` ADD `message_kind` text DEFAULT 'group' NOT NULL;--> statement-breakpoint
CREATE INDEX `messages_recipient_id_idx` ON `messages` (`recipient_id`);--> statement-breakpoint
CREATE INDEX `messages_kind_idx` ON `messages` (`message_kind`);--> statement-breakpoint
UPDATE `users` SET `role` = 'ADMIN' WHERE lower(trim(`email`)) = 'sahar@amanadigital.ma' OR lower(trim(`username`)) = 'sahar';
