ALTER TABLE `project_comments` ADD `workspace_id` integer NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
ALTER TABLE `project_dependencies` ADD `workspace_id` integer NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
ALTER TABLE `task_dependencies` ADD `workspace_id` integer NOT NULL REFERENCES workspaces(id);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_files` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer,
	`project_id` integer,
	`task_id` integer,
	`uploaded_by` integer,
	`name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`previous_version_id` integer,
	`approval_status` text DEFAULT 'Draft' NOT NULL,
	`approved_by` integer,
	`approved_at` integer,
	`r2_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`workspace_id` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`previous_version_id`) REFERENCES `__new_files`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_files`("id", "client_id", "project_id", "task_id", "uploaded_by", "name", "mime_type", "size_bytes", "version", "previous_version_id", "approval_status", "approved_by", "approved_at", "r2_key", "created_at", "workspace_id") SELECT "id", "client_id", "project_id", "task_id", "uploaded_by", "name", "mime_type", "size_bytes", "version", "previous_version_id", "approval_status", "approved_by", "approved_at", "r2_key", "created_at", "workspace_id" FROM `files`;--> statement-breakpoint
DROP TABLE `files`;--> statement-breakpoint
ALTER TABLE `__new_files` RENAME TO `files`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `files_workspace_date_idx` ON `files` (`workspace_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `files_client_id_idx` ON `files` (`client_id`);--> statement-breakpoint
CREATE INDEX `files_project_id_idx` ON `files` (`project_id`);--> statement-breakpoint
CREATE INDEX `files_task_id_idx` ON `files` (`task_id`);--> statement-breakpoint
CREATE TABLE `__new_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`assigned_to` integer,
	`priority` text NOT NULL,
	`deadline` text,
	`status` text NOT NULL,
	`project_id` integer,
	`parent_task_id` integer,
	`recurrence_rule` text,
	`estimated_hours` real DEFAULT 0 NOT NULL,
	`completed_at` integer,
	`workspace_id` integer,
	FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`parent_task_id`) REFERENCES `__new_tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_tasks`("id", "title", "description", "assigned_to", "priority", "deadline", "status", "project_id", "parent_task_id", "recurrence_rule", "estimated_hours", "completed_at", "workspace_id") SELECT "id", "title", "description", "assigned_to", "priority", "deadline", "status", "project_id", "parent_task_id", "recurrence_rule", "estimated_hours", "completed_at", "workspace_id" FROM `tasks`;--> statement-breakpoint
DROP TABLE `tasks`;--> statement-breakpoint
ALTER TABLE `__new_tasks` RENAME TO `tasks`;--> statement-breakpoint
CREATE INDEX `tasks_workspace_status_idx` ON `tasks` (`workspace_id`,`status`);--> statement-breakpoint
CREATE INDEX `tasks_assignee_deadline_idx` ON `tasks` (`assigned_to`,`deadline`);--> statement-breakpoint
CREATE INDEX `tasks_project_id_idx` ON `tasks` (`project_id`);
