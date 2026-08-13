import * as schema from "./schema";
import type { Database } from "./index";
import { sql } from "drizzle-orm";
import { hash } from "bcryptjs";

/**
 * Populate a brand-new database with the records already represented by the
 * dashboard. Existing installations are never overwritten.
 */
let seedPromise: Promise<void> | undefined;

async function configuredSeedPassword() {
  try {
    const workers = await import("cloudflare:workers");
    const workerEnv = workers.env as Record<string, unknown>;
    const workerPassword = workerEnv.AMANA_SEED_PASSWORD;

    if (typeof workerPassword === "string" && workerPassword.trim()) {
      return workerPassword.trim();
    }
  } catch {
    // Node scripts do not expose cloudflare:workers.
  }

  const nodePassword = process.env.AMANA_SEED_PASSWORD?.trim();
  return nodePassword || undefined;
}

async function seedCredential() {
  const configured = await configuredSeedPassword();
  if (configured && configured.length >= 12) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AMANA_SEED_PASSWORD must be configured with at least 12 characters before the first production seed.",
    );
  }

  const generated = `${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}!aA7`;
  console.warn(
    `AMANA_SEED_PASSWORD is not configured. Local seed accounts use this one-time password: ${generated}`,
  );
  return generated;
}

export function ensureSeeded(database: Database) {
  seedPromise ??= seedDatabase(database).catch(error => {
    seedPromise = undefined;
    throw error;
  });
  return seedPromise;
}

async function seedDatabase(database: Database) {
  const db = database as any;
  // Sites applies committed migrations before production starts. Probe once
  // and only execute the slower bootstrap DDL for genuinely empty/legacy
  // preview databases; running failed ALTER statements on every Worker cold
  // start previously delayed login requests.
  let schemaReady = true;
  try {
    await db.select().from(schema.users).limit(1);
  } catch {
    schemaReady = false;
  }

  if (!schemaReady) {
    const statements = [
      "CREATE TABLE IF NOT EXISTS clients (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, name text NOT NULL, company text NOT NULL, phone text NOT NULL, email text NOT NULL, address text, service text NOT NULL, status text NOT NULL, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS users (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, name text NOT NULL, email text NOT NULL, role text NOT NULL, password_hash text)",
      "CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (email)",
      "CREATE TABLE IF NOT EXISTS projects (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, client_id integer NOT NULL REFERENCES clients(id), name text NOT NULL, assigned_to integer REFERENCES users(id), description text, start_date text, deadline text, status text NOT NULL, progress integer DEFAULT 0 NOT NULL)",
      "CREATE TABLE IF NOT EXISTS tasks (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, title text NOT NULL, description text, assigned_to integer REFERENCES users(id), priority text NOT NULL, deadline text, status text NOT NULL)",
      "CREATE TABLE IF NOT EXISTS client_notes (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, client_id integer NOT NULL REFERENCES clients(id), author_id integer REFERENCES users(id), type text NOT NULL, content text NOT NULL, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS files (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, client_id integer REFERENCES clients(id), uploaded_by integer REFERENCES users(id), name text NOT NULL, mime_type text NOT NULL, r2_key text NOT NULL, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS workspaces (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, name text NOT NULL, created_by integer, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS sessions (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, user_id integer NOT NULL REFERENCES users(id), token_hash text NOT NULL UNIQUE, expires_at integer NOT NULL, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS workspace_members (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_id integer NOT NULL REFERENCES workspaces(id), user_id integer NOT NULL REFERENCES users(id))",
      "CREATE TABLE IF NOT EXISTS activity_logs (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_id integer, user_id integer, action text NOT NULL, entity_type text NOT NULL, entity_id integer, details text, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS notifications (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, user_id integer NOT NULL REFERENCES users(id), type text NOT NULL, message text NOT NULL, read integer DEFAULT false NOT NULL, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS messages (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_id integer NOT NULL REFERENCES workspaces(id), sender_id integer NOT NULL REFERENCES users(id), recipient_id integer REFERENCES users(id), message_kind text DEFAULT 'group' NOT NULL, content text NOT NULL, attachment_url text, attachment_key text, attachment_type text, attachment_name text, attachment_size integer, attachment_duration integer, deleted_at integer, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS project_comments (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, project_id integer NOT NULL REFERENCES projects(id), author_id integer REFERENCES users(id), content text NOT NULL, created_at integer NOT NULL)",
      "CREATE TABLE IF NOT EXISTS task_checklist (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, task_id integer NOT NULL REFERENCES tasks(id), label text NOT NULL, completed integer DEFAULT false NOT NULL)",
      "CREATE TABLE IF NOT EXISTS invoices (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, client_id integer NOT NULL REFERENCES clients(id), workspace_id integer, amount integer NOT NULL, status text NOT NULL, due_date text, created_at integer NOT NULL)",
    ];

    for (const statement of statements) {
      await db.run(sql.raw(statement));
    }
  }

  // Existing local databases may have only the original core tables.
  // Create newer authentication/calendar tables even when `users` already exists.
  const requiredTables = [
    `CREATE TABLE IF NOT EXISTS sessions (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      user_id integer NOT NULL REFERENCES users(id),
      token_hash text NOT NULL UNIQUE,
      expires_at integer NOT NULL,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS activity_logs (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer,
      user_id integer,
      action text NOT NULL,
      entity_type text NOT NULL,
      entity_id integer,
      details text,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS meetings (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      client_id integer REFERENCES clients(id),
      project_id integer REFERENCES projects(id),
      organizer_id integer REFERENCES users(id),
      title text NOT NULL,
      event_type text DEFAULT 'Meeting' NOT NULL,
      starts_at integer NOT NULL,
      ends_at integer NOT NULL,
      location text,
      notes text,
      reminder_at integer,
      reminder_sent integer DEFAULT false NOT NULL,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS calendar_event_attendees (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      event_id integer NOT NULL REFERENCES meetings(id),
      user_id integer NOT NULL REFERENCES users(id),
      response_status text DEFAULT 'Pending' NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS file_versions (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      file_id integer NOT NULL REFERENCES files(id),
      version_number integer NOT NULL,
      version_label text NOT NULL,
      name text NOT NULL,
      mime_type text NOT NULL,
      size_bytes integer NOT NULL,
      r2_key text NOT NULL,
      created_by integer REFERENCES users(id),
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS file_tags (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      file_id integer NOT NULL REFERENCES files(id),
      tag text NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS file_approvals (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      file_id integer NOT NULL REFERENCES files(id),
      status text NOT NULL,
      action_by integer REFERENCES users(id),
      comment text,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS file_comments (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      file_id integer NOT NULL REFERENCES files(id),
      author_id integer REFERENCES users(id),
      content text NOT NULL,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS file_shares (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      file_id integer NOT NULL REFERENCES files(id),
      token_hash text NOT NULL UNIQUE,
      created_by integer REFERENCES users(id),
      expires_at integer,
      revoked_at integer,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS milestones (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      project_id integer NOT NULL REFERENCES projects(id),
      name text NOT NULL,
      description text,
      due_date text,
      status text DEFAULT 'Not Started' NOT NULL,
      weight integer DEFAULT 1 NOT NULL,
      completed_at integer
    )`,
    `CREATE TABLE IF NOT EXISTS project_dependencies (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      project_id integer NOT NULL REFERENCES projects(id),
      depends_on_project_id integer NOT NULL REFERENCES projects(id)
    )`,
    `CREATE TABLE IF NOT EXISTS task_dependencies (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      task_id integer NOT NULL REFERENCES tasks(id),
      depends_on_task_id integer NOT NULL REFERENCES tasks(id)
    )`,
    `CREATE TABLE IF NOT EXISTS leads (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      owner_id integer REFERENCES users(id),
      name text NOT NULL,
      company text,
      email text,
      phone text,
      source text,
      stage text DEFAULT 'Lead' NOT NULL,
      estimated_value integer DEFAULT 0 NOT NULL,
      last_interaction_at integer,
      converted_client_id integer REFERENCES clients(id),
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS proposals (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      lead_id integer REFERENCES leads(id),
      client_id integer REFERENCES clients(id),
      created_by integer REFERENCES users(id),
      title text NOT NULL,
      amount integer NOT NULL,
      status text DEFAULT 'Draft' NOT NULL,
      valid_until text,
      created_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS payments (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      invoice_id integer NOT NULL REFERENCES invoices(id),
      amount integer NOT NULL,
      method text NOT NULL,
      reference text,
      received_at integer NOT NULL,
      recorded_by integer REFERENCES users(id)
    )`,
    `CREATE TABLE IF NOT EXISTS whatsapp_settings (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL UNIQUE REFERENCES workspaces(id),
      enabled integer DEFAULT false NOT NULL,
      updated_by integer REFERENCES users(id),
      updated_at integer NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS whatsapp_jobs (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      workspace_id integer NOT NULL REFERENCES workspaces(id),
      recipient_user_id integer NOT NULL REFERENCES users(id),
      event_kind text NOT NULL,
      event_id integer NOT NULL,
      idempotency_key text NOT NULL UNIQUE,
      recipient_phone text,
      payload text NOT NULL,
      status text DEFAULT 'pending' NOT NULL,
      attempts integer DEFAULT 0 NOT NULL,
      next_attempt_at integer NOT NULL,
      provider_message_id text,
      last_error text,
      created_at integer NOT NULL,
      sent_at integer
    )`,
  ];

  for (const statement of requiredTables) {
    await db.run(sql.raw(statement));
  }

  /*
   * Run compatibility repairs even when the users table already exists.
   * Older databases may be readable but still miss columns expected by the
   * current Drizzle schema.
   */
  const additions = [
    // sessions
    "ALTER TABLE sessions ADD created_at integer",

    // users
    "ALTER TABLE users ADD phone text",
    "ALTER TABLE users ADD department text",
    "ALTER TABLE users ADD username text",
    "ALTER TABLE users ADD avatar_url text",
    "ALTER TABLE users ADD last_login integer",
    "ALTER TABLE users ADD last_activity integer",
    "ALTER TABLE users ADD joined_at integer",
    "ALTER TABLE users ADD weekly_capacity_hours integer DEFAULT 40 NOT NULL",
    "ALTER TABLE users ADD fcm_token text",
    "ALTER TABLE users ADD disabled integer DEFAULT false NOT NULL",
    "ALTER TABLE users ADD client_id integer REFERENCES clients(id)",
    "ALTER TABLE users ADD workspace_id integer REFERENCES workspaces(id)",
    "ALTER TABLE users ADD notify_calendar integer DEFAULT true NOT NULL",
    "ALTER TABLE users ADD notify_client integer DEFAULT true NOT NULL",
    "ALTER TABLE users ADD notify_task integer DEFAULT true NOT NULL",
    "ALTER TABLE users ADD notify_project integer DEFAULT true NOT NULL",
    "ALTER TABLE users ADD notify_browser integer DEFAULT true NOT NULL",
    "ALTER TABLE users ADD notify_mobile_push integer DEFAULT true NOT NULL",
    "ALTER TABLE users ADD notify_whatsapp integer DEFAULT true NOT NULL",
    "ALTER TABLE messages ADD recipient_id integer REFERENCES users(id)",
    "ALTER TABLE messages ADD message_kind text DEFAULT 'group' NOT NULL",

    // clients
    "ALTER TABLE clients ADD lead_source text",
    "ALTER TABLE clients ADD conversion_date text",
    "ALTER TABLE clients ADD last_interaction_at integer",
    "ALTER TABLE clients ADD workspace_id integer REFERENCES workspaces(id)",

    // projects
    "ALTER TABLE projects ADD health text DEFAULT 'On Track' NOT NULL",
    "ALTER TABLE projects ADD budget_amount integer DEFAULT 0 NOT NULL",
    "ALTER TABLE projects ADD spent_amount integer DEFAULT 0 NOT NULL",
    "ALTER TABLE projects ADD workspace_id integer REFERENCES workspaces(id)",

    // tasks
    "ALTER TABLE tasks ADD progress integer DEFAULT 0 NOT NULL",
    "ALTER TABLE tasks ADD project_id integer REFERENCES projects(id)",
    "ALTER TABLE tasks ADD parent_task_id integer REFERENCES tasks(id)",
    "ALTER TABLE tasks ADD recurrence_rule text",
    "ALTER TABLE tasks ADD estimated_hours real DEFAULT 0 NOT NULL",
    "ALTER TABLE tasks ADD completed_at integer",
    "ALTER TABLE tasks ADD created_at integer",
    "ALTER TABLE tasks ADD workspace_id integer REFERENCES workspaces(id)",

    // supporting tables
    "ALTER TABLE client_notes ADD workspace_id integer REFERENCES workspaces(id)",
    "ALTER TABLE activity_logs ADD client_id integer REFERENCES clients(id)",
    "ALTER TABLE activity_logs ADD project_id integer REFERENCES projects(id)",
    "ALTER TABLE project_comments ADD workspace_id integer REFERENCES workspaces(id)",
    "ALTER TABLE invoices ADD project_id integer REFERENCES projects(id)",
    "ALTER TABLE invoices ADD invoice_number text",
    "ALTER TABLE invoices ADD issued_date text",
    "ALTER TABLE invoices ADD paid_at integer",

    // files
    "ALTER TABLE files ADD workspace_id integer REFERENCES workspaces(id)",
    "ALTER TABLE files ADD project_id integer REFERENCES projects(id)",
    "ALTER TABLE files ADD task_id integer REFERENCES tasks(id)",
    "ALTER TABLE files ADD assigned_to integer REFERENCES users(id)",
    "ALTER TABLE files ADD size_bytes integer DEFAULT 0 NOT NULL",
    "ALTER TABLE files ADD asset_type text DEFAULT 'asset' NOT NULL",
    "ALTER TABLE files ADD version integer DEFAULT 1 NOT NULL",
    "ALTER TABLE files ADD version_label text DEFAULT 'v1.0' NOT NULL",
    "ALTER TABLE files ADD previous_version_id integer REFERENCES files(id)",
    "ALTER TABLE files ADD approval_status text DEFAULT 'Draft' NOT NULL",
    "ALTER TABLE files ADD category text DEFAULT 'Other' NOT NULL",
    "ALTER TABLE files ADD description text",
    "ALTER TABLE files ADD visibility text DEFAULT 'Internal Only' NOT NULL",
    "ALTER TABLE files ADD approved_by integer REFERENCES users(id)",
    "ALTER TABLE files ADD approved_at integer",
  ];

  for (const statement of additions) {
    try {
      await db.run(sql.raw(statement));
    } catch {
      // The column already exists.
    }
  }

  const compatibilityIndexes = [
    "CREATE INDEX IF NOT EXISTS meetings_workspace_start_idx ON meetings (workspace_id, starts_at)",
    "CREATE UNIQUE INDEX IF NOT EXISTS calendar_attendees_event_user_unique ON calendar_event_attendees (event_id, user_id)",
    "CREATE INDEX IF NOT EXISTS calendar_attendees_user_idx ON calendar_event_attendees (user_id)",
    "CREATE UNIQUE INDEX IF NOT EXISTS file_versions_file_number_unique ON file_versions (file_id, version_number)",
    "CREATE INDEX IF NOT EXISTS file_versions_file_idx ON file_versions (file_id)",
    "CREATE UNIQUE INDEX IF NOT EXISTS file_tags_file_tag_unique ON file_tags (file_id, tag)",
    "CREATE INDEX IF NOT EXISTS file_tags_tag_idx ON file_tags (tag)",
    "CREATE INDEX IF NOT EXISTS file_approvals_file_idx ON file_approvals (file_id)",
    "CREATE INDEX IF NOT EXISTS file_comments_file_idx ON file_comments (file_id)",
    "CREATE INDEX IF NOT EXISTS file_shares_file_idx ON file_shares (file_id)",
    "CREATE INDEX IF NOT EXISTS milestones_project_idx ON milestones (project_id)",
    "CREATE UNIQUE INDEX IF NOT EXISTS project_dependencies_unique ON project_dependencies (project_id, depends_on_project_id)",
    "CREATE UNIQUE INDEX IF NOT EXISTS task_dependencies_unique ON task_dependencies (task_id, depends_on_task_id)",
    "CREATE INDEX IF NOT EXISTS leads_workspace_stage_idx ON leads (workspace_id, stage)",
    "CREATE INDEX IF NOT EXISTS proposals_workspace_status_idx ON proposals (workspace_id, status)",
    "CREATE INDEX IF NOT EXISTS payments_invoice_idx ON payments (invoice_id)",
    "CREATE INDEX IF NOT EXISTS whatsapp_jobs_queue_idx ON whatsapp_jobs (status, next_attempt_at)",
    "CREATE INDEX IF NOT EXISTS whatsapp_jobs_workspace_idx ON whatsapp_jobs (workspace_id, created_at)",
  ];
  for (const statement of compatibilityIndexes) {
    try { await db.run(sql.raw(statement)); } catch { /* legacy index repair is best-effort */ }
  }

  const notificationAdditions = [
    "ALTER TABLE notifications ADD title text DEFAULT 'Notification' NOT NULL",
    "ALTER TABLE notifications ADD priority text DEFAULT 'medium' NOT NULL",
    "ALTER TABLE notifications ADD event_id integer",
  ];
  for (const statement of notificationAdditions) {
    try { await db.run(sql.raw(statement)); } catch { /* column already exists */ }
  }
  try {
    await db.run(sql.raw("CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications (user_id, read, created_at)"));
    await db.run(sql.raw("CREATE INDEX IF NOT EXISTS notifications_event_id_idx ON notifications (event_id)"));
  } catch { /* legacy database repair remains usable without indexes */ }

  let [workspace] = await db.select().from(schema.workspaces).limit(1);
  if (!workspace) [workspace] = await db.insert(schema.workspaces).values({ name: "Amana Digital", createdAt: new Date() }).returning();
  const existingUsers = await db.select().from(schema.users);

  // In local development, keep the seeded admin account aligned with
  // AMANA_SEED_PASSWORD. Production passwords are never reset here.
  const configuredLocalPassword = await configuredSeedPassword();
  if (
    process.env.NODE_ENV !== "production" &&
    configuredLocalPassword &&
    configuredLocalPassword.length >= 12
  ) {
    const adminPasswordHash = await hash(configuredLocalPassword, 12);
    await db
      .update(schema.users)
      .set({ passwordHash: adminPasswordHash, disabled: false })
      .where(sql`lower(trim(${schema.users.email})) = ${"admin@amanadigital.ma"}`);
  }
  
  if (existingUsers.length) {
    const legacyImane = existingUsers.find((user: any) => user.email === "imane@amanadigital.ma");
    if (legacyImane && !existingUsers.some((user: any) => user.email === "chaimae@amanadigital.ma")) {
      const replacement = { name: "Chaimae", username: "chaimae", email: "chaimae@amanadigital.ma", role: "INTERN", department: "Content Creation", workspaceId: workspace.id };
      await db.update(schema.users).set(replacement).where(sql`${schema.users.id} = ${legacyImane.id}`);
      Object.assign(legacyImane, replacement);
    }
    const requiredEmails = [
      "admin@amanadigital.ma", "meryem@amanadigital.ma", "anas@amanadigital.ma",
      "youssef@amanadigital.ma", "hiba@amanadigital.ma", "hibabenjeddi5@gmail.com",
      "sahar@amanadigital.ma", "amine@amanadigital.ma", "chaimae@amanadigital.ma",
    ];
    const canonicalReady = existingUsers.every((user: any) => user.workspaceId === workspace.id) && requiredEmails.every(email => {
      const user = existingUsers.find((candidate: any) => candidate.email === email);
      const expectedRole = ["hiba@amanadigital.ma", "hibabenjeddi5@gmail.com"].includes(email) ? "INTERN" : null;
      return user?.passwordHash && user.workspaceId === workspace.id && user.username
        && (!expectedRole || user.role === expectedRole)
        && (email !== "admin@amanadigital.ma" || user.name === "Amine");
    });
    if (canonicalReady) {
      // Existing installations are authoritative. Never re-run starter
      // business seeding on a normal server restart or API request.
      return;
    }
    let defaultPassword: string | undefined;
    const usersMissingPassword = existingUsers.some((user: any) => !user.passwordHash);
    defaultPassword = usersMissingPassword ? await hash(await seedCredential(), 12) : undefined;
    for (const user of existingUsers) {
      const role = user.role === "administrator" ? "ADMIN" : user.role === "client_manager" ? "PROJECT_MANAGER" : user.role === "team_member" ? "EMPLOYEE" : user.role;
      await db.update(schema.users).set({ role, passwordHash: user.passwordHash ?? defaultPassword, workspaceId: workspace.id }).where(sql`${schema.users.id} = ${user.id}`);
    }
    const canonicalUsers = [
      { name: "Amine", username: "amine", email: "admin@amanadigital.ma", role: "ADMIN", department: "Direction" },
      { name: "Meryem", username: "meryem", email: "meryem@amanadigital.ma", role: "PROJECT_MANAGER", department: "Client Management" },
      { name: "Anas", username: "anas", email: "anas@amanadigital.ma", role: "EMPLOYEE", department: "Web Development" },
      { name: "Youssef", username: "youssef", email: "youssef@amanadigital.ma", role: "EMPLOYEE", department: "Web Development Intern" },
      { name: "Hiba", username: "hiba", email: "hiba@amanadigital.ma", role: "INTERN", department: "Web Development Intern" },
      { name: "Hiba", username: "hiba-benjeddi", email: "hibabenjeddi5@gmail.com", role: "INTERN", department: "Web Development Intern" },
      { name: "Sahar", username: "sahar", email: "sahar@amanadigital.ma", role: "ADMIN", department: "Video Editing" },
      { name: "Amine", username: "amine-intern", email: "amine@amanadigital.ma", role: "INTERN", department: "Web Development Intern" },
      { name: "Chaimae", username: "chaimae", email: "chaimae@amanadigital.ma", role: "INTERN", department: "Content Creation" },
    ];
    for (const canonical of canonicalUsers) {
      const existing = existingUsers.find((user: any) => user.email === canonical.email);
      if (existing) {
        await db.update(schema.users).set({ ...canonical, workspaceId: workspace.id }).where(sql`${schema.users.id} = ${existing.id}`);
      } else {
        defaultPassword ??= await hash(await seedCredential(), 12);
        await db.insert(schema.users).values({ ...canonical, passwordHash: defaultPassword, workspaceId: workspace.id });
      }
    }
    await db.run(sql.raw(`UPDATE clients SET workspace_id = ${workspace.id} WHERE workspace_id IS NULL`));
    await db.run(sql.raw(`UPDATE projects SET workspace_id = ${workspace.id} WHERE workspace_id IS NULL`));
    await db.run(sql.raw(`UPDATE tasks SET workspace_id = ${workspace.id} WHERE workspace_id IS NULL`));
    await db.run(sql.raw(`UPDATE files SET workspace_id = ${workspace.id} WHERE workspace_id IS NULL`));
    // Existing installations are authoritative. The compatibility work above
    // may repair user metadata, but it must never repopulate projects/tasks/
    // clients after the application has already been used.
    return;
  }

  const defaultPassword = await hash(await seedCredential(), 12);

  const seedUsers = [
    {
      name: "Amine",
      username: "amine",
      email: "admin@amanadigital.ma",
      role: "ADMIN",
      department: "Direction",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Meryem",
      username: "meryem",
      email: "meryem@amanadigital.ma",
      role: "PROJECT_MANAGER",
      department: "Client Management",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Anas",
      username: "anas",
      email: "anas@amanadigital.ma",
      role: "EMPLOYEE",
      department: "Web Development",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Youssef",
      username: "youssef",
      email: "youssef@amanadigital.ma",
      role: "EMPLOYEE",
      department: "Web Development Intern",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Hiba",
      username: "hiba",
      email: "hiba@amanadigital.ma",
      role: "INTERN",
      department: "Web Development Intern",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Hiba",
      username: "hiba-benjeddi",
      email: "hibabenjeddi5@gmail.com",
      role: "INTERN",
      department: "Web Development Intern",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Sahar",
      username: "sahar",
      email: "sahar@amanadigital.ma",
      role: "EMPLOYEE",
      department: "Video Editing",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Amine",
      username: "amine-intern",
      email: "amine@amanadigital.ma",
      role: "INTERN",
      department: "Web Development Intern",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
    {
      name: "Chaimae",
      username: "chaimae",
      email: "chaimae@amanadigital.ma",
      role: "INTERN",
      department: "Content Creation",
      passwordHash: defaultPassword,
      workspaceId: workspace.id,
    },
  ];

  for (const user of seedUsers) {
    await db
      .insert(schema.users)
      .values(user)
      .onConflictDoNothing();
  }

  await seedBusinessData(db, workspace.id);
}

/** Local SQLite and production D1 stay separate, but empty installations get
 * the same starter workspace. Existing business records are never replaced. */
async function seedBusinessData(db: any, workspaceId: number) {
  const workspaceRows = (table: any) => db.select().from(table).where(sql`${table.workspaceId} = ${workspaceId}`);
  if (!(await workspaceRows(schema.clients)).length) {
    const seedClients = [
      { name: "Traversa Logistics", company: "Traversa Logistics", phone: "+212 6 10 00 00 01", email: "contact@traversa.ma", service: "Digital Marketing", status: "Active", createdAt: new Date("2026-07-01"), workspaceId },
      { name: "Beauty Lounge Agadir", company: "Beauty Lounge Agadir", phone: "+212 6 10 00 00 02", email: "contact@beautylounge.ma", service: "Social Media", status: "Active", createdAt: new Date("2026-07-02"), workspaceId },
      { name: "Wild Morocco Adventures", company: "Wild Morocco Adventures", phone: "+212 6 10 00 00 03", email: "contact@wildmorocco.ma", service: "Website Development", status: "Active", createdAt: new Date("2026-07-03"), workspaceId },
      { name: "Doctor Plus", company: "Doctor Plus", phone: "+212 6 10 00 00 04", email: "contact@doctorplus.ma", service: "Website Development", status: "Active", createdAt: new Date("2026-07-04"), workspaceId },
      { name: "Atlas Fitness Club", company: "Atlas Fitness Club", phone: "+212 6 10 00 00 05", email: "contact@atlasfitness.ma", service: "Video Production", status: "Active", createdAt: new Date("2026-07-05"), workspaceId },
      { name: "Bellourya", company: "Bellourya", phone: "+212 6 10 00 00 06", email: "contact@bellourya.ma", service: "Branding & Design", status: "Active", createdAt: new Date("2026-07-06"), workspaceId },
      { name: "Electrophone 44", company: "electrophone 44", phone: "+212 6 10 00 00 07", email: "contact@electrophone44.ma", service: "Website Development", status: "Completed", createdAt: new Date("2026-07-07"), workspaceId },
      { name: "Blue Para", company: "Blue Para", phone: "+212 6 10 00 00 08", email: "contact@bluepara.ma", service: "Website Development", status: "Completed", createdAt: new Date("2026-07-08"), workspaceId },
      { name: "Extrême Nettoyage 19", company: "Extrême Nettoyage 19", phone: "+33 6 10 00 00 19", email: "contact@extreme-nettoyage19.fr", service: "Website Development", status: "Completed", createdAt: new Date("2026-07-09"), workspaceId },
    ];

    for (const client of seedClients) {
      await db.insert(schema.clients).values(client).onConflictDoNothing();
    }
  }

  const users = (await db.select().from(schema.users)).filter((user: any) => user.workspaceId === workspaceId);
  const clients = await workspaceRows(schema.clients);
  const userId = (email: string) => users.find((user: any) => user.email.toLowerCase() === email)?.id;
  const clientId = (company: string) => clients.find((client: any) => client.company === company)?.id;

  if (!(await workspaceRows(schema.projects)).length) {
    const seedProjects = [
      { name: "traversa", clientId: clientId("Traversa Logistics"), assignedTo: null, deadline: "2026-08-12", status: "Not Started", progress: 0, budgetAmount: 1000, workspaceId },
      { name: "beauty lounge", clientId: clientId("Beauty Lounge Agadir"), assignedTo: userId("sahar@amanadigital.ma"), deadline: "2026-07-31", status: "In Progress", progress: 65, budgetAmount: 900, workspaceId },
      { name: "Gym Transformation Reel", clientId: clientId("Atlas Fitness Club"), assignedTo: userId("chaimae@amanadigital.ma"), deadline: "2026-07-31", status: "In Progress", progress: 50, budgetAmount: 790, workspaceId },
      { name: "Wild Morocco Website", clientId: clientId("Wild Morocco Adventures"), assignedTo: userId("admin@amanadigital.ma"), deadline: "2026-08-14", status: "Waiting For Client", progress: 0, budgetAmount: 850, workspaceId },
      { name: "Auto École Website", clientId: clientId("Wild Morocco Adventures"), assignedTo: userId("admin@amanadigital.ma"), deadline: "2026-07-27", status: "Waiting For Client", progress: 100, budgetAmount: 600, workspaceId },
      { name: "Doctor", clientId: clientId("Doctor Plus"), assignedTo: userId("anas@amanadigital.ma"), deadline: "2026-08-10", status: "Review", progress: 90, budgetAmount: 1000, workspaceId },
      { name: "Bellourya", clientId: clientId("Bellourya"), assignedTo: userId("amine@amanadigital.ma"), deadline: "2026-08-11", status: "Review", progress: 100, budgetAmount: 0, workspaceId },
      { name: "extreme nettoyage 19", clientId: clientId("Extrême Nettoyage 19"), assignedTo: userId("hibabenjeddi5@gmail.com"), deadline: "2026-07-26", status: "Completed", progress: 100, budgetAmount: 0, workspaceId },
      { name: "electrophone", clientId: clientId("electrophone 44"), assignedTo: userId("anas@amanadigital.ma"), deadline: "2026-07-25", status: "Completed", progress: 100, budgetAmount: 0, workspaceId },
      { name: "blue para", clientId: clientId("Blue Para"), assignedTo: userId("anas@amanadigital.ma"), deadline: "2026-07-26", status: "Completed", progress: 100, budgetAmount: 1200, workspaceId },
    ];

    for (const project of seedProjects) {
      await db.insert(schema.projects).values(project).onConflictDoNothing();
    }
  }

  if (!(await workspaceRows(schema.tasks)).length) {
    const seedTasks = [
      { title: "Design Homepage UI", assignedTo: userId("hibabenjeddi5@gmail.com"), priority: "Medium", deadline: "2026-07-31", status: "Done", progress: 100, estimatedHours: 8, completedAt: new Date("2026-07-31T18:00:00+01:00"), createdAt: new Date("2026-07-28"), workspaceId },
      { title: "Edit Instagram Reel", assignedTo: userId("sahar@amanadigital.ma"), priority: "Medium", deadline: "2026-07-30", status: "To Do", progress: 0, estimatedHours: 6, createdAt: new Date("2026-07-28"), workspaceId },
      { title: "creation des post instagrame", assignedTo: userId("chaimae@amanadigital.ma"), priority: "Medium", deadline: "2026-08-08", status: "To Do", progress: 0, estimatedHours: 0, createdAt: new Date("2026-08-01"), workspaceId },
    ];

    for (const task of seedTasks) {
      await db.insert(schema.tasks).values(task).onConflictDoNothing();
    }
  }

  if (!(await workspaceRows(schema.meetings)).length) {
    const organizerId = userId("admin@amanadigital.ma");
    const seedMeetings = [
      { title: "meeting", eventType: "Meeting", startsAt: new Date("2026-08-04T12:25:00+01:00"), endsAt: new Date("2026-08-04T13:25:00+01:00"), organizerId, createdAt: new Date("2026-08-04"), workspaceId },
      { title: "meeting", eventType: "Meeting", startsAt: new Date("2026-08-05T13:04:00+01:00"), endsAt: new Date("2026-08-05T14:04:00+01:00"), organizerId, createdAt: new Date("2026-08-04"), workspaceId },
      { title: "meeting", eventType: "Meeting", startsAt: new Date("2026-08-06T12:00:00+01:00"), endsAt: new Date("2026-08-06T13:00:00+01:00"), organizerId, createdAt: new Date("2026-08-04"), workspaceId },
      { title: "meeting", eventType: "Call", startsAt: new Date("2026-08-06T15:47:00+01:00"), endsAt: new Date("2026-08-06T16:47:00+01:00"), organizerId, createdAt: new Date("2026-08-04"), workspaceId },
      { title: "team event", eventType: "Team Event", startsAt: new Date("2026-08-07T12:23:00+01:00"), endsAt: new Date("2026-08-07T13:23:00+01:00"), organizerId, createdAt: new Date("2026-08-04"), workspaceId },
    ];

    for (const meeting of seedMeetings) {
      await db.insert(schema.meetings).values(meeting).onConflictDoNothing();
    }
  }
}