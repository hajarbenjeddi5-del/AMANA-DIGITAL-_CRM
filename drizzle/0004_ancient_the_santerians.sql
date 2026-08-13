CREATE TABLE `leads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`owner_id` integer,
	`name` text NOT NULL,
	`company` text,
	`email` text,
	`phone` text,
	`source` text,
	`stage` text DEFAULT 'Lead' NOT NULL,
	`estimated_value` integer DEFAULT 0 NOT NULL,
	`last_interaction_at` integer,
	`converted_client_id` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`converted_client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `leads_workspace_stage_idx` ON `leads` (`workspace_id`,`stage`);--> statement-breakpoint
CREATE TABLE `meetings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`client_id` integer,
	`project_id` integer,
	`organizer_id` integer,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`location` text,
	`notes` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`organizer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `meetings_workspace_start_idx` ON `meetings` (`workspace_id`,`starts_at`);--> statement-breakpoint
CREATE TABLE `milestones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`project_id` integer NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`due_date` text,
	`status` text DEFAULT 'Not Started' NOT NULL,
	`weight` integer DEFAULT 1 NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `milestones_project_idx` ON `milestones` (`project_id`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`invoice_id` integer NOT NULL,
	`amount` integer NOT NULL,
	`method` text NOT NULL,
	`reference` text,
	`received_at` integer NOT NULL,
	`recorded_by` integer,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `payments_invoice_idx` ON `payments` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `project_dependencies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`depends_on_project_id` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`depends_on_project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_dependencies_unique` ON `project_dependencies` (`project_id`,`depends_on_project_id`);--> statement-breakpoint
CREATE TABLE `proposals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_id` integer NOT NULL,
	`lead_id` integer,
	`client_id` integer,
	`created_by` integer,
	`title` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text DEFAULT 'Draft' NOT NULL,
	`valid_until` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `proposals_workspace_status_idx` ON `proposals` (`workspace_id`,`status`);--> statement-breakpoint
CREATE TABLE `task_dependencies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` integer NOT NULL,
	`depends_on_task_id` integer NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`depends_on_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_dependencies_unique` ON `task_dependencies` (`task_id`,`depends_on_task_id`);--> statement-breakpoint
ALTER TABLE `activity_logs` ADD `client_id` integer REFERENCES clients(id);--> statement-breakpoint
ALTER TABLE `activity_logs` ADD `project_id` integer REFERENCES projects(id);--> statement-breakpoint
CREATE INDEX `activity_workspace_date_idx` ON `activity_logs` (`workspace_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `activity_user_idx` ON `activity_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `activity_client_idx` ON `activity_logs` (`client_id`);--> statement-breakpoint
CREATE INDEX `activity_project_idx` ON `activity_logs` (`project_id`);--> statement-breakpoint
ALTER TABLE `clients` ADD `lead_source` text;--> statement-breakpoint
ALTER TABLE `clients` ADD `conversion_date` text;--> statement-breakpoint
ALTER TABLE `clients` ADD `last_interaction_at` integer;--> statement-breakpoint
CREATE INDEX `clients_workspace_status_idx` ON `clients` (`workspace_id`,`status`);--> statement-breakpoint
CREATE INDEX `clients_workspace_company_idx` ON `clients` (`workspace_id`,`company`);--> statement-breakpoint
ALTER TABLE `files` ADD `project_id` integer REFERENCES projects(id);--> statement-breakpoint
ALTER TABLE `files` ADD `task_id` integer REFERENCES tasks(id);--> statement-breakpoint
ALTER TABLE `files` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `files` ADD `previous_version_id` integer REFERENCES files(id);--> statement-breakpoint
ALTER TABLE `files` ADD `approval_status` text DEFAULT 'Draft' NOT NULL;--> statement-breakpoint
ALTER TABLE `files` ADD `approved_by` integer REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `files` ADD `approved_at` integer;--> statement-breakpoint
CREATE INDEX `files_workspace_date_idx` ON `files` (`workspace_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `files_client_id_idx` ON `files` (`client_id`);--> statement-breakpoint
CREATE INDEX `files_project_id_idx` ON `files` (`project_id`);--> statement-breakpoint
CREATE INDEX `files_task_id_idx` ON `files` (`task_id`);--> statement-breakpoint
ALTER TABLE `invoices` ADD `project_id` integer REFERENCES projects(id);--> statement-breakpoint
ALTER TABLE `invoices` ADD `invoice_number` text;--> statement-breakpoint
UPDATE `invoices` SET `invoice_number` = 'LEGACY-' || `id` WHERE `invoice_number` IS NULL;--> statement-breakpoint
ALTER TABLE `invoices` ADD `issued_date` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `paid_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_workspace_number_unique` ON `invoices` (`workspace_id`,`invoice_number`);--> statement-breakpoint
CREATE INDEX `invoices_workspace_status_idx` ON `invoices` (`workspace_id`,`status`);--> statement-breakpoint
CREATE INDEX `invoices_client_id_idx` ON `invoices` (`client_id`);--> statement-breakpoint
ALTER TABLE `projects` ADD `health` text DEFAULT 'On Track' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `budget_amount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `spent_amount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `projects_workspace_status_idx` ON `projects` (`workspace_id`,`status`);--> statement-breakpoint
CREATE INDEX `projects_assigned_to_idx` ON `projects` (`assigned_to`);--> statement-breakpoint
CREATE INDEX `projects_client_id_idx` ON `projects` (`client_id`);--> statement-breakpoint
ALTER TABLE `tasks` ADD `project_id` integer REFERENCES projects(id);--> statement-breakpoint
ALTER TABLE `tasks` ADD `parent_task_id` integer REFERENCES tasks(id);--> statement-breakpoint
ALTER TABLE `tasks` ADD `recurrence_rule` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `estimated_hours` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `completed_at` integer;--> statement-breakpoint
CREATE INDEX `tasks_workspace_status_idx` ON `tasks` (`workspace_id`,`status`);--> statement-breakpoint
CREATE INDEX `tasks_assignee_deadline_idx` ON `tasks` (`assigned_to`,`deadline`);--> statement-breakpoint
CREATE INDEX `tasks_project_id_idx` ON `tasks` (`project_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `weekly_capacity_hours` integer DEFAULT 40 NOT NULL;
