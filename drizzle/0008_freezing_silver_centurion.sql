CREATE TABLE `calendar_event_attendees` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`event_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`response_status` text DEFAULT 'Pending' NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`) REFERENCES `meetings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_attendees_event_user_unique` ON `calendar_event_attendees` (`event_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `calendar_attendees_user_idx` ON `calendar_event_attendees` (`user_id`);--> statement-breakpoint
ALTER TABLE `meetings` ADD `reminder_at` integer;--> statement-breakpoint
ALTER TABLE `meetings` ADD `reminder_sent` integer DEFAULT false NOT NULL;