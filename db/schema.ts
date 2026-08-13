import { type AnySQLiteColumn, index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  username: text("username"),
  email: text("email").notNull().unique(),
  role: text("role", { enum: ["ADMIN", "SUPERVISOR", "PROJECT_MANAGER", "CONTENT_MANAGER", "DESIGNER", "INTERN", "EMPLOYEE", "CLIENT"] }).notNull(),
  passwordHash: text("password_hash"),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  phone: text("phone"),
  department: text("department"),
  avatarUrl: text("avatar_url"),
  lastLogin: integer("last_login", { mode: "timestamp" }),
  lastActivity: integer("last_activity", { mode: "timestamp" }),
  joinedAt: integer("joined_at", { mode: "timestamp" }),
  disabled: integer("disabled", { mode: "boolean" }).notNull().default(false),
  clientId: integer("client_id").references(() => clients.id),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
  weeklyCapacityHours: integer("weekly_capacity_hours").notNull().default(40),
  fcmToken: text("fcm_token"),
  notifyCalendar: integer("notify_calendar", { mode: "boolean" }).notNull().default(true),
  notifyClient: integer("notify_client", { mode: "boolean" }).notNull().default(true),
  notifyTask: integer("notify_task", { mode: "boolean" }).notNull().default(true),
  notifyProject: integer("notify_project", { mode: "boolean" }).notNull().default(true),
  notifyBrowser: integer("notify_browser", { mode: "boolean" }).notNull().default(true),
  notifyMobilePush: integer("notify_mobile_push", { mode: "boolean" }).notNull().default(true),
  notifyWhatsApp: integer("notify_whatsapp", { mode: "boolean" }).notNull().default(true),
});

export const workspaces = sqliteTable("workspaces", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdBy: integer("created_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  senderId: integer("sender_id").notNull().references(() => users.id),
  recipientId: integer("recipient_id").references(() => users.id),
  messageKind: text("message_kind", { enum: ["group", "private"] }).notNull().default("group"),
  content: text("content").notNull(),
  attachmentUrl: text("attachment_url"),
  attachmentKey: text("attachment_key"),
  attachmentType: text("attachment_type", { enum: ["image", "file", "audio"] }),
  attachmentName: text("attachment_name"),
  attachmentSize: integer("attachment_size"),
  attachmentDuration: integer("attachment_duration"),
  replyToMessageId: integer("reply_to_message_id").references((): AnySQLiteColumn => messages.id, { onDelete: "set null" }),
  forwardedFromMessageId: integer("forwarded_from_message_id").references((): AnySQLiteColumn => messages.id, { onDelete: "set null" }),
  deletedAt: integer("deleted_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  workspaceMessageIdx: index("messages_workspace_message_idx").on(table.workspaceId, table.id),
  senderIdx: index("messages_sender_id_idx").on(table.senderId),
  recipientIdx: index("messages_recipient_id_idx").on(table.recipientId),
  kindIdx: index("messages_kind_idx").on(table.messageKind),
}));


export const messageReactions = sqliteTable("message_reactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: integer("message_id").notNull().references(() => messages.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  emoji: text("emoji").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  messageIdx: index("message_reactions_message_idx").on(table.messageId),
  userIdx: index("message_reactions_user_idx").on(table.userId),
  uniqueReaction: uniqueIndex("message_reactions_unique").on(table.messageId, table.userId, table.emoji),
}));

export const messageThreadClears = sqliteTable("message_thread_clears", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  userId: integer("user_id").notNull().references(() => users.id),
  peerId: integer("peer_id").notNull().references(() => users.id),
  clearedThroughMessageId: integer("cleared_through_message_id").notNull().default(0),
  clearedAt: integer("cleared_at", { mode: "timestamp" }).notNull(),
}, table => ({
  userPeerUnique: uniqueIndex("message_thread_clears_user_peer_unique").on(table.userId, table.peerId),
  workspaceUserIdx: index("message_thread_clears_workspace_user_idx").on(table.workspaceId, table.userId),
}));

export const chatReadStates = sqliteTable("chat_read_states", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  lastReadMessageId: integer("last_read_message_id").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
}, table => ({
  userUnique: uniqueIndex("chat_read_states_user_unique").on(table.userId),
  workspaceUserIdx: index("chat_read_states_workspace_user_idx").on(table.workspaceId, table.userId),
}));

export const clients = sqliteTable("clients", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  company: text("company").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  address: text("address"),
  service: text("service").notNull(),
  status: text("status", { enum: ["Lead", "Qualified", "Proposal Sent", "Negotiation", "Won", "Client", "Inactive", "Lost", "Prospect", "Active", "Completed"] }).notNull(),
  leadSource: text("lead_source"),
  conversionDate: text("conversion_date"),
  lastInteractionAt: integer("last_interaction_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
}, table => ({
  workspaceStatusIdx: index("clients_workspace_status_idx").on(table.workspaceId, table.status),
  workspaceCompanyIdx: index("clients_workspace_company_idx").on(table.workspaceId, table.company),
}));

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  clientId: integer("client_id").notNull().references(() => clients.id),
  name: text("name").notNull(),
  assignedTo: integer("assigned_to").references(() => users.id),
  description: text("description"),
  startDate: text("start_date"),
  deadline: text("deadline"),
  status: text("status").notNull(),
  progress: integer("progress").notNull().default(0),
  health: text("health", { enum: ["On Track", "At Risk", "Delayed"] }).notNull().default("On Track"),
  budgetAmount: integer("budget_amount").notNull().default(0),
  spentAmount: integer("spent_amount").notNull().default(0),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
}, table => ({
  workspaceStatusIdx: index("projects_workspace_status_idx").on(table.workspaceId, table.status),
  assigneeIdx: index("projects_assigned_to_idx").on(table.assignedTo),
  clientIdx: index("projects_client_id_idx").on(table.clientId),
}));

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  description: text("description"),
  assignedTo: integer("assigned_to").references(() => users.id),
  priority: text("priority").notNull(),
  deadline: text("deadline"),
  status: text("status").notNull(),
  progress: integer("progress").notNull().default(0),
  projectId: integer("project_id").references(() => projects.id),
  parentTaskId: integer("parent_task_id").references((): AnySQLiteColumn => tasks.id),
  recurrenceRule: text("recurrence_rule"),
  estimatedHours: real("estimated_hours").notNull().default(0),
  completedAt: integer("completed_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
}, table => ({
  workspaceStatusIdx: index("tasks_workspace_status_idx").on(table.workspaceId, table.status),
  assigneeDeadlineIdx: index("tasks_assignee_deadline_idx").on(table.assignedTo, table.deadline),
  projectIdx: index("tasks_project_id_idx").on(table.projectId),
}));

export const notes = sqliteTable("client_notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  clientId: integer("client_id").notNull().references(() => clients.id),
  authorId: integer("author_id").references(() => users.id),
  type: text("type").notNull(),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const workspaceMembers = sqliteTable("workspace_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  userId: integer("user_id").notNull().references(() => users.id),
});

export const activityLogs = sqliteTable("activity_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
  userId: integer("user_id").references(() => users.id),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id"),
  clientId: integer("client_id").references(() => clients.id),
  projectId: integer("project_id").references(() => projects.id),
  details: text("details"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  workspaceDateIdx: index("activity_workspace_date_idx").on(table.workspaceId, table.createdAt),
  userIdx: index("activity_user_idx").on(table.userId),
  clientIdx: index("activity_client_idx").on(table.clientId),
  projectIdx: index("activity_project_idx").on(table.projectId),
}));

export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  type: text("type").notNull(),
  title: text("title").notNull().default("Notification"),
  priority: text("priority", { enum: ["low", "medium", "high"] }).notNull().default("medium"),
  eventId: integer("event_id"),
  message: text("message").notNull(),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  userUnreadIdx: index("notifications_user_unread_idx").on(table.userId, table.read, table.createdAt),
  eventIdx: index("notifications_event_id_idx").on(table.eventId),
}));

export const projectComments = sqliteTable("project_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  projectId: integer("project_id").notNull().references(() => projects.id),
  authorId: integer("author_id").references(() => users.id),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const taskChecklist = sqliteTable("task_checklist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id").notNull().references(() => tasks.id),
  label: text("label").notNull(),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
});

export const invoices = sqliteTable("invoices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  clientId: integer("client_id").notNull().references(() => clients.id),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
  amount: integer("amount").notNull(),
  status: text("status", { enum: ["Draft", "Sent", "Paid", "Overdue"] }).notNull(),
  projectId: integer("project_id").references(() => projects.id),
  invoiceNumber: text("invoice_number").notNull(),
  issuedDate: text("issued_date"),
  paidAt: integer("paid_at", { mode: "timestamp" }),
  dueDate: text("due_date"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  invoiceNumberUnique: uniqueIndex("invoices_workspace_number_unique").on(table.workspaceId, table.invoiceNumber),
  workspaceStatusIdx: index("invoices_workspace_status_idx").on(table.workspaceId, table.status),
  clientIdx: index("invoices_client_id_idx").on(table.clientId),
}));

export const files = sqliteTable("files", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  clientId: integer("client_id").references(() => clients.id),
  projectId: integer("project_id").references(() => projects.id),
  taskId: integer("task_id").references(() => tasks.id),
  uploadedBy: integer("uploaded_by").references(() => users.id),
  assignedTo: integer("assigned_to").references(() => users.id),
  assetType: text("asset_type", { enum: ["asset", "avatar"] }).notNull().default("asset"),
  name: text("name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  version: integer("version").notNull().default(1),
  versionLabel: text("version_label").notNull().default("v1.0"),
  previousVersionId: integer("previous_version_id").references((): AnySQLiteColumn => files.id),
  approvalStatus: text("approval_status", { enum: ["Draft", "Review", "Approved", "Published", "Archived"] }).notNull().default("Draft"),
  category: text("category").notNull().default("Other"),
  description: text("description"),
  visibility: text("visibility", { enum: ["Internal Only", "Client Visible", "Public Share"] }).notNull().default("Internal Only"),
  approvedBy: integer("approved_by").references(() => users.id),
  approvedAt: integer("approved_at", { mode: "timestamp" }),
  r2Key: text("r2_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  workspaceId: integer("workspace_id").references(() => workspaces.id),
}, table => ({
  workspaceDateIdx: index("files_workspace_date_idx").on(table.workspaceId, table.createdAt),
  workspaceAssetTypeIdx: index("files_workspace_asset_type_idx").on(table.workspaceId, table.assetType),
  clientIdx: index("files_client_id_idx").on(table.clientId),
  projectIdx: index("files_project_id_idx").on(table.projectId),
  taskIdx: index("files_task_id_idx").on(table.taskId),
  assignedIdx: index("files_assigned_to_idx").on(table.assignedTo),
  categoryStatusIdx: index("files_category_status_idx").on(table.category, table.approvalStatus),
}));

export const fileVersions = sqliteTable("file_versions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  fileId: integer("file_id").notNull().references(() => files.id),
  versionNumber: integer("version_number").notNull(),
  versionLabel: text("version_label").notNull(),
  name: text("name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  r2Key: text("r2_key").notNull(),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  fileVersionUnique: uniqueIndex("file_versions_file_number_unique").on(table.fileId, table.versionNumber),
  fileIdx: index("file_versions_file_idx").on(table.fileId),
}));

export const fileTags = sqliteTable("file_tags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  fileId: integer("file_id").notNull().references(() => files.id),
  tag: text("tag").notNull(),
}, table => ({
  fileTagUnique: uniqueIndex("file_tags_file_tag_unique").on(table.fileId, table.tag),
  tagIdx: index("file_tags_tag_idx").on(table.tag),
}));

export const fileApprovals = sqliteTable("file_approvals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  fileId: integer("file_id").notNull().references(() => files.id),
  status: text("status").notNull(),
  actionBy: integer("action_by").references(() => users.id),
  comment: text("comment"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({ fileIdx: index("file_approvals_file_idx").on(table.fileId) }));

export const fileComments = sqliteTable("file_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  fileId: integer("file_id").notNull().references(() => files.id),
  authorId: integer("author_id").references(() => users.id),
  content: text("content").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({ fileIdx: index("file_comments_file_idx").on(table.fileId) }));

export const fileShares = sqliteTable("file_shares", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  fileId: integer("file_id").notNull().references(() => files.id),
  tokenHash: text("token_hash").notNull().unique(),
  createdBy: integer("created_by").references(() => users.id),
  expiresAt: integer("expires_at", { mode: "timestamp" }),
  revokedAt: integer("revoked_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({ fileIdx: index("file_shares_file_idx").on(table.fileId) }));

export const milestones = sqliteTable("milestones", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  projectId: integer("project_id").notNull().references(() => projects.id),
  name: text("name").notNull(),
  description: text("description"),
  dueDate: text("due_date"),
  status: text("status", { enum: ["Not Started", "In Progress", "Completed"] }).notNull().default("Not Started"),
  weight: integer("weight").notNull().default(1),
  completedAt: integer("completed_at", { mode: "timestamp" }),
}, table => ({
  projectIdx: index("milestones_project_idx").on(table.projectId),
}));

export const projectDependencies = sqliteTable("project_dependencies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  projectId: integer("project_id").notNull().references(() => projects.id),
  dependsOnProjectId: integer("depends_on_project_id").notNull().references(() => projects.id),
}, table => ({
  uniqueDependency: uniqueIndex("project_dependencies_unique").on(table.projectId, table.dependsOnProjectId),
}));

export const taskDependencies = sqliteTable("task_dependencies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  taskId: integer("task_id").notNull().references(() => tasks.id),
  dependsOnTaskId: integer("depends_on_task_id").notNull().references(() => tasks.id),
}, table => ({
  uniqueDependency: uniqueIndex("task_dependencies_unique").on(table.taskId, table.dependsOnTaskId),
}));

export const leads = sqliteTable("leads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  ownerId: integer("owner_id").references(() => users.id),
  name: text("name").notNull(),
  company: text("company"),
  email: text("email"),
  phone: text("phone"),
  source: text("source"),
  stage: text("stage", { enum: ["Lead", "Qualified", "Proposal Sent", "Negotiation", "Won", "Lost"] }).notNull().default("Lead"),
  estimatedValue: integer("estimated_value").notNull().default(0),
  lastInteractionAt: integer("last_interaction_at", { mode: "timestamp" }),
  convertedClientId: integer("converted_client_id").references(() => clients.id),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  workspaceStageIdx: index("leads_workspace_stage_idx").on(table.workspaceId, table.stage),
}));

export const proposals = sqliteTable("proposals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  leadId: integer("lead_id").references(() => leads.id),
  clientId: integer("client_id").references(() => clients.id),
  createdBy: integer("created_by").references(() => users.id),
  title: text("title").notNull(),
  amount: integer("amount").notNull(),
  status: text("status", { enum: ["Draft", "Sent", "Accepted", "Rejected", "Expired"] }).notNull().default("Draft"),
  validUntil: text("valid_until"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  workspaceStatusIdx: index("proposals_workspace_status_idx").on(table.workspaceId, table.status),
}));

export const payments = sqliteTable("payments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  amount: integer("amount").notNull(),
  method: text("method", { enum: ["Cash", "Bank Transfer", "Stripe", "PayPal"] }).notNull(),
  reference: text("reference"),
  receivedAt: integer("received_at", { mode: "timestamp" }).notNull(),
  recordedBy: integer("recorded_by").references(() => users.id),
}, table => ({
  invoiceIdx: index("payments_invoice_idx").on(table.invoiceId),
}));

export const meetings = sqliteTable("meetings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  clientId: integer("client_id").references(() => clients.id),
  projectId: integer("project_id").references(() => projects.id),
  organizerId: integer("organizer_id").references(() => users.id),
  title: text("title").notNull(),
  eventType: text("event_type", { enum: ["Meeting", "Call", "Follow-up", "Team Event"] }).notNull().default("Meeting"),
  startsAt: integer("starts_at", { mode: "timestamp" }).notNull(),
  endsAt: integer("ends_at", { mode: "timestamp" }).notNull(),
  location: text("location"),
  notes: text("notes"),
  reminderAt: integer("reminder_at", { mode: "timestamp" }),
  reminderSent: integer("reminder_sent", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
}, table => ({
  workspaceStartIdx: index("meetings_workspace_start_idx").on(table.workspaceId, table.startsAt),
}));

export const calendarEventAttendees = sqliteTable("calendar_event_attendees", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  eventId: integer("event_id").notNull().references(() => meetings.id),
  userId: integer("user_id").notNull().references(() => users.id),
  responseStatus: text("response_status", { enum: ["Pending", "Accepted", "Declined"] }).notNull().default("Pending"),
}, table => ({
  eventUserUnique: uniqueIndex("calendar_attendees_event_user_unique").on(table.eventId, table.userId),
  userIdx: index("calendar_attendees_user_idx").on(table.userId),
}));

export const whatsappSettings = sqliteTable("whatsapp_settings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().unique().references(() => workspaces.id),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  updatedBy: integer("updated_by").references(() => users.id),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const whatsappJobs = sqliteTable("whatsapp_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull().references(() => workspaces.id),
  recipientUserId: integer("recipient_user_id").notNull().references(() => users.id),
  eventKind: text("event_kind").notNull(),
  eventId: integer("event_id").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  recipientPhone: text("recipient_phone"),
  payload: text("payload").notNull(),
  status: text("status", { enum: ["pending", "processing", "retry", "sent", "failed", "skipped"] }).notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: integer("next_attempt_at", { mode: "timestamp" }).notNull(),
  providerMessageId: text("provider_message_id"),
  lastError: text("last_error"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  sentAt: integer("sent_at", { mode: "timestamp" }),
}, table => ({
  queueIdx: index("whatsapp_jobs_queue_idx").on(table.status, table.nextAttemptAt),
  workspaceIdx: index("whatsapp_jobs_workspace_idx").on(table.workspaceId, table.createdAt),
}));
