ALTER TABLE `messages` ADD `reply_to_message_id` integer REFERENCES `messages`(`id`) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `messages` ADD `forwarded_from_message_id` integer REFERENCES `messages`(`id`) ON DELETE SET NULL;
--> statement-breakpoint
CREATE TABLE `message_reactions` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `message_id` integer NOT NULL,
  `user_id` integer NOT NULL,
  `emoji` text NOT NULL,
  `created_at` integer NOT NULL,
  FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `message_reactions_message_idx` ON `message_reactions` (`message_id`);
--> statement-breakpoint
CREATE INDEX `message_reactions_user_idx` ON `message_reactions` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `message_reactions_unique` ON `message_reactions` (`message_id`,`user_id`,`emoji`);
