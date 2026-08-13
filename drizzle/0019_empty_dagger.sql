CREATE TABLE `whatsapp_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`recipient_user_id` integer NOT NULL,
	`event_kind` text NOT NULL,
	`event_id` integer NOT NULL,
	`idempotency_key` text NOT NULL,
	`recipient_phone` text,
	`payload` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`provider_message_id` text,
	`last_error` text,
	`created_at` integer NOT NULL,
	`sent_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recipient_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whatsapp_jobs_idempotency_key_unique` ON `whatsapp_jobs` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `whatsapp_jobs_queue_idx` ON `whatsapp_jobs` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE INDEX `whatsapp_jobs_workspace_idx` ON `whatsapp_jobs` (`workspace_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `whatsapp_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`updated_by` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whatsapp_settings_workspace_id_unique` ON `whatsapp_settings` (`workspace_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `notify_whatsapp` integer DEFAULT true NOT NULL;