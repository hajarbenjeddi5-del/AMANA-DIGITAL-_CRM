CREATE TABLE IF NOT EXISTS `chat_read_states` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `workspace_id` integer NOT NULL,
  `user_id` integer NOT NULL,
  `last_read_message_id` integer DEFAULT 0 NOT NULL,
  `updated_at` integer NOT NULL,
  FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS `chat_read_states_user_unique` ON `chat_read_states` (`user_id`);
CREATE INDEX IF NOT EXISTS `chat_read_states_workspace_user_idx` ON `chat_read_states` (`workspace_id`,`user_id`);
