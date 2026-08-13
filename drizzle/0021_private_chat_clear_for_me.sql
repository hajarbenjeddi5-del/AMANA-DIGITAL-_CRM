CREATE TABLE `message_thread_clears` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `workspace_id` integer NOT NULL REFERENCES `workspaces`(`id`),
  `user_id` integer NOT NULL REFERENCES `users`(`id`),
  `peer_id` integer NOT NULL REFERENCES `users`(`id`),
  `cleared_through_message_id` integer DEFAULT 0 NOT NULL,
  `cleared_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `message_thread_clears_user_peer_unique` ON `message_thread_clears` (`user_id`,`peer_id`);
--> statement-breakpoint
CREATE INDEX `message_thread_clears_workspace_user_idx` ON `message_thread_clears` (`workspace_id`,`user_id`);
