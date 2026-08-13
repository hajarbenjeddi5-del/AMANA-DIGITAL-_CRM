CREATE TABLE `file_approvals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`file_id` integer NOT NULL,
	`status` text NOT NULL,
	`action_by` integer,
	`comment` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`action_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `file_approvals_file_idx` ON `file_approvals` (`file_id`);--> statement-breakpoint
CREATE TABLE `file_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`file_id` integer NOT NULL,
	`author_id` integer,
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `file_comments_file_idx` ON `file_comments` (`file_id`);--> statement-breakpoint
CREATE TABLE `file_shares` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`file_id` integer NOT NULL,
	`token_hash` text NOT NULL,
	`created_by` integer,
	`expires_at` integer,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `file_shares_token_hash_unique` ON `file_shares` (`token_hash`);--> statement-breakpoint
CREATE INDEX `file_shares_file_idx` ON `file_shares` (`file_id`);--> statement-breakpoint
CREATE TABLE `file_tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`file_id` integer NOT NULL,
	`tag` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `file_tags_file_tag_unique` ON `file_tags` (`file_id`,`tag`);--> statement-breakpoint
CREATE INDEX `file_tags_tag_idx` ON `file_tags` (`tag`);--> statement-breakpoint
CREATE TABLE `file_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`file_id` integer NOT NULL,
	`version_number` integer NOT NULL,
	`version_label` text NOT NULL,
	`name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`r2_key` text NOT NULL,
	`created_by` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `file_versions_file_number_unique` ON `file_versions` (`file_id`,`version_number`);--> statement-breakpoint
CREATE INDEX `file_versions_file_idx` ON `file_versions` (`file_id`);--> statement-breakpoint
ALTER TABLE `files` ADD `assigned_to` integer REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `files` ADD `version_label` text DEFAULT 'v1.0' NOT NULL;--> statement-breakpoint
ALTER TABLE `files` ADD `category` text DEFAULT 'Other' NOT NULL;--> statement-breakpoint
ALTER TABLE `files` ADD `description` text;--> statement-breakpoint
ALTER TABLE `files` ADD `visibility` text DEFAULT 'Internal Only' NOT NULL;--> statement-breakpoint
CREATE INDEX `files_assigned_to_idx` ON `files` (`assigned_to`);--> statement-breakpoint
CREATE INDEX `files_category_status_idx` ON `files` (`category`,`approval_status`);