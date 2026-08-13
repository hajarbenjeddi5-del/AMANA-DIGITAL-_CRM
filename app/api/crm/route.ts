import { and, eq, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import * as schema from "@/db/schema";
import { authenticate, canAssignTasksToOthers, canMutate, canViewAllProjects, isEmployeeRole, isManagementRole, unauthorized } from "@/lib/auth";
import { AgencyService } from "@/lib/services/agency-service";
import { WhatsAppService } from "@/lib/services/whatsapp-service";
import { NotificationService } from "@/lib/services/notification-service";
import { hashPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

const tableByResource = {
  clients: schema.clients,
  projects: schema.projects,
  tasks: schema.tasks,
  users: schema.users,
  notes: schema.notes,
  workspaces: schema.workspaces,
  notifications: schema.notifications,
  activity: schema.activityLogs,
  dashboard: schema.invoices,
} as const;

type Resource = keyof typeof tableByResource;

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

function auditDetails(request: Request, payload: Record<string, unknown>) {
  const forwarded = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return JSON.stringify({ ...payload, ipAddress: forwarded || null });
}

function normalizeRole(value: unknown) {
  const role = String(value ?? "EMPLOYEE").trim().toUpperCase().replace(/[\s-]+/g, "_");
  const aliases: Record<string, string> = {
    ADMINISTRATOR: "ADMIN",
    CLIENT_MANAGER: "PROJECT_MANAGER",
    PROJECTMANAGER: "PROJECT_MANAGER",
    TEAM_MEMBER: "EMPLOYEE",
  };
  return aliases[role] ?? role;
}


function canManageActivityLogs(user: { role?: string | null; email?: string | null; name?: string | null; username?: string | null }) {
  const role = normalizeRole(user.role);
  const email = String(user.email ?? "").trim().toLowerCase();
  const name = String(user.name ?? "").trim().toLowerCase();
  const username = String(user.username ?? "").trim().toLowerCase();

  // Amine/Admin keeps full audit control. Meryem and Sahar receive the same
  // Log Activity delete / clear-all capability even if their email or role
  // changes, while other users remain read-only/blocked.
  return (
    role === "ADMIN" ||
    role === "SUPERVISOR" ||
    email === "meryem@amanadigital.ma" ||
    email === "sahar@amanadigital.ma" ||
    name === "meryem" ||
    name === "sahar" ||
    username === "meryem" ||
    username === "sahar"
  );
}

async function context(request: Request) {
  const db = getDb();
  if (process.env.NODE_ENV !== "production") await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return { error: unauthorized() };
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource") as Resource | null;
  if (!resource || !(resource in tableByResource)) return { error: jsonError("Unknown CRM resource.") };
  if (request.method === "GET") {
    if (["clients", "notes"].includes(resource) && !isManagementRole(user.role) && user.role !== "CLIENT") return { error: unauthorized(403) };
    if (resource === "activity" && !canManageActivityLogs(user)) return { error: unauthorized(403) };
  }
  if (request.method !== "GET" && resource !== "activity" && !canMutate(user.role, resource, request.method)) return { error: unauthorized(403) };
  if (request.method !== "GET" && resource === "dashboard") return { error: unauthorized(403) };
  if (request.method !== "GET" && resource === "activity" && (request.method !== "DELETE" || !canManageActivityLogs(user))) return { error: unauthorized(403) };
  return { db: db as any, url, resource, user };
}

async function formattedList(db: any, resource: Resource, url: URL, user: any) {
  if (resource === "dashboard") {
    return new AgencyService(db, user).dashboard();
  }
  if (resource === "clients") {
    const rows = await db.select().from(schema.clients);
    return rows.filter((row: any) => row.workspaceId === user.workspaceId && (user.role !== "CLIENT" || row.id === user.clientId));
  }
  if (resource === "users") {
    const [rows, workspaceProjects, workspaceTasks, logs] = await Promise.all([
      db.select().from(schema.users),
      db.select().from(schema.projects),
      db.select().from(schema.tasks),
      db.select().from(schema.activityLogs),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    // Amana Digital uses one agency-wide staff directory. Historical workspace
    // switching left some valid employees attached to a different workspace,
    // which made the administrator see only their own account. Internal roles
    // therefore receive every internal user; external clients remain isolated.
    const visibleUsers = rows.filter((row: any) =>
      !row.disabled && (user.role === "CLIENT" ? row.id === user.id : normalizeRole(row.role) !== "CLIENT"),
    ).sort((left: any, right: any) => {
      const priority = ["ADMIN", "SUPERVISOR", "PROJECT_MANAGER", "CONTENT_MANAGER", "DESIGNER", "EMPLOYEE", "INTERN"];
      return priority.indexOf(normalizeRole(left.role)) - priority.indexOf(normalizeRole(right.role))
        || String(left.name).localeCompare(String(right.name));
    });
    return visibleUsers.map(({ passwordHash: _, ...row }: any) => {
      const memberProjects = workspaceProjects.filter((project: any) => project.workspaceId === user.workspaceId && project.assignedTo === row.id);
      const memberTasks = workspaceTasks.filter((task: any) => task.workspaceId === user.workspaceId && task.assignedTo === row.id);
      const openTasks = memberTasks.filter((task: any) => task.status !== "Done");
      const completedTasks = memberTasks.filter((task: any) => task.status === "Done");
      const delayedTasks = openTasks.filter((task: any) => task.deadline && task.deadline < today);
      const assignedHours = openTasks.reduce((sum: number, task: any) => sum + Number(task.estimatedHours || 0), 0);
      const completedHours = completedTasks.reduce((sum: number, task: any) => sum + Number(task.estimatedHours || 0), 0);
      const capacityHours = row.weeklyCapacityHours ?? 40;
      const workload = Math.round(assignedHours / Math.max(capacityHours, 1) * 100);
      const projectsDelivered = memberProjects.filter((project: any) => project.status === "Completed").length;
      const completionRate = memberTasks.length ? completedTasks.length / memberTasks.length : 1;
      const onTimeRate = completedTasks.length ? completedTasks.filter((task: any) => !task.deadline || !task.completedAt || new Date(task.completedAt).toISOString().slice(0, 10) <= task.deadline).length / completedTasks.length : 1;
      const deliveryRate = memberProjects.length ? projectsDelivered / memberProjects.length : 1;
      const performanceScore = memberTasks.length || memberProjects.length ? Math.round((completionRate * .6 + onTimeRate * .25 + deliveryRate * .15) * 100) : 0;
      const completionDurations = completedTasks.filter((task: any) => task.createdAt && task.completedAt).map((task: any) => (+new Date(task.completedAt) - +new Date(task.createdAt)) / 86_400_000);
      const latestLog = logs.filter((log: any) => log.workspaceId === user.workspaceId && log.userId === row.id).sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];
      const lastActivity = row.lastActivity ?? latestLog?.createdAt ?? row.lastLogin;
      const minutesIdle = lastActivity ? (Date.now() - +new Date(lastActivity)) / 60_000 : Infinity;
      const presenceStatus = workload > 100 ? "Busy" : minutesIdle <= 5 ? "Online" : minutesIdle <= 30 ? "Away" : "Offline";
      const result = { ...row, role: normalizeRole(row.role), lastActivity, presenceStatus, assignedProjects: memberProjects.filter((project: any) => project.status !== "Completed").length, assignedTasks: openTasks.length, assignedHours, completedHours, remainingHours: Math.max(capacityHours - assignedHours, 0), workload, loadStatus: workload > 100 ? "Overloaded" : workload > 80 ? "High" : workload > 50 ? "Normal" : "Underloaded", completedTasks: completedTasks.length, delayedTasks: delayedTasks.length, projectsDelivered, averageCompletionDays: completionDurations.length ? Math.round(completionDurations.reduce((sum: number, days: number) => sum + days, 0) / completionDurations.length * 10) / 10 : 0, performanceScore };
      // Employees need names and avatars for Team Chat, not private staff,
      // capacity, performance, or contact details.
      return isManagementRole(user.role) || row.id === user.id
        ? result
        : { id: row.id, name: row.name, role: normalizeRole(row.role), avatarUrl: row.avatarUrl, presenceStatus };
    });
  }
  if (resource === "workspaces") return user.role === "ADMIN" ? db.select().from(schema.workspaces) : db.select().from(schema.workspaces).where(eq(schema.workspaces.id, user.workspaceId));
  if (resource === "notifications") return db.select().from(schema.notifications).where(eq(schema.notifications.userId, user.id));
  if (resource === "activity") {
    if (!["ADMIN", "SUPERVISOR", "PROJECT_MANAGER"].includes(user.role)) return [];
    const rows = await db.select().from(schema.activityLogs).where(eq(schema.activityLogs.workspaceId, user.workspaceId));
    const userId = Number(url.searchParams.get("userId"));
    const clientId = Number(url.searchParams.get("clientId"));
    const projectId = Number(url.searchParams.get("projectId"));
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    return rows.filter((row: any) => (!userId || row.userId === userId) && (!clientId || row.clientId === clientId) && (!projectId || row.projectId === projectId) && (!from || +new Date(row.createdAt) >= +new Date(from)) && (!to || +new Date(row.createdAt) <= +new Date(`${to}T23:59:59`)));
  }
  if (resource === "notes") {
    const clientId = Number(url.searchParams.get("clientId"));
    const rows = await db.select().from(schema.notes);
    return (clientId ? rows.filter((row: any) => row.clientId === clientId) : rows).filter((row: any) =>
      row.workspaceId === user.workspaceId && (user.role !== "CLIENT" || row.clientId === user.clientId),
    );
  }

  const [users, clients] = await Promise.all([
    db.select().from(schema.users),
    db.select().from(schema.clients),
  ]);
  if (resource === "projects") {
    const [allProjects, allTasks] = await Promise.all([
      db.select().from(schema.projects),
      db.select().from(schema.tasks),
    ]);
    const involvedProjectIds = new Set(allTasks
      .filter((task: any) => task.workspaceId === user.workspaceId && task.assignedTo === user.id && task.projectId)
      .map((task: any) => task.projectId));
    // Enforce visibility before serializing any project data. Admin, project
    // managers, and the content lead (Sahar) see the full pipeline. Everyone
    // else sees only owned projects or projects linked through assigned tasks.
    const rows = allProjects.filter((row: any) => row.workspaceId === user.workspaceId && (
      user.role === "CLIENT" ? row.clientId === user.clientId
        : canViewAllProjects(user) || row.assignedTo === user.id || involvedProjectIds.has(row.id)
    ));
    return rows.map((row: any) => ({
      id: row.id,
      title: row.name,
      clientId: row.clientId,
      client: clients.find((client: any) => client.id === row.clientId)?.company ?? "Unknown client",
      ownerId: row.assignedTo,
      owner: users.find((user: any) => user.id === row.assignedTo)?.name ?? "Unassigned",
      description: row.description ?? "",
      due: row.deadline ?? "",
      progress: row.progress,
      status: row.status,
      health: row.health,
      budgetAmount: isManagementRole(user.role) ? row.budgetAmount : undefined,
      spentAmount: isManagementRole(user.role) ? row.spentAmount : undefined,
      remainingDays: row.deadline && /^\d{4}-\d{2}-\d{2}$/.test(row.deadline) ? Math.ceil((+new Date(`${row.deadline}T23:59:59`) - Date.now()) / 86_400_000) : null,
      budgetUsage: isManagementRole(user.role) && row.budgetAmount ? Math.round(row.spentAmount / row.budgetAmount * 100) : undefined,
      color: "#4f7cff",
    }));
  }
  let rows = await db.select().from(schema.tasks);
  rows = rows.filter((row: any) => row.workspaceId === user.workspaceId && (!isEmployeeRole(user.role) || row.assignedTo === user.id));
  return rows.map((row: any) => ({
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    assignedTo: row.assignedTo,
    assignee: users.find((user: any) => user.id === row.assignedTo)?.name ?? "Unassigned",
    priority: row.priority,
    due: row.deadline ?? "",
    done: row.status === "Done",
    status: row.status,
    projectId: row.projectId,
    parentTaskId: row.parentTaskId,
    recurrenceRule: row.recurrenceRule,
    estimatedHours: row.estimatedHours,
    progress: row.progress,
  }));
}

export async function GET(request: Request) {
  const ctx = await context(request);
  if ("error" in ctx) return ctx.error;
  return Response.json(await formattedList(ctx.db, ctx.resource, ctx.url, ctx.user), {
    headers: {
      "cache-control": "private, no-store, no-cache, max-age=0, must-revalidate",
      "vary": "Cookie",
    },
  });
}

export async function POST(request: Request) {
  const ctx = await context(request);
  if ("error" in ctx) return ctx.error;
  const body = await request.json() as Record<string, unknown>;
  let values: Record<string, unknown>;
  let oneTimeTemporaryPassword: string | undefined;

  switch (ctx.resource) {
    case "clients":
      values = { name: body.name, company: body.company, phone: body.phone, email: body.email, address: body.address ?? null, service: body.service, status: body.status ?? "Lead", leadSource: body.leadSource ?? null, lastInteractionAt: new Date(), createdAt: new Date(), workspaceId: ctx.user.workspaceId };
      break;
    case "projects":
      values = { name: body.title, clientId: body.clientId, assignedTo: body.ownerId ?? null, description: body.description ?? null, startDate: body.startDate ?? null, deadline: body.due, status: body.status, progress: body.progress ?? 0, health: "On Track", budgetAmount: body.budgetAmount ?? 0, spentAmount: body.spentAmount ?? 0, workspaceId: ctx.user.workspaceId };
      break;
    case "tasks": {
      // Never trust assignedTo from the browser. Regular users are always
      // self-assigned; only Admin/Project Manager may target another member.
      const requestedAssignee = Number(body.assignedTo) || ctx.user.id;
      const taskAssignee = canAssignTasksToOthers(ctx.user.role) ? requestedAssignee : ctx.user.id;
      const [assigneeUser] = await ctx.db.select().from(schema.users).where(eq(schema.users.id, taskAssignee)).limit(1);
      if (!assigneeUser || assigneeUser.disabled || normalizeRole(assigneeUser.role) === "CLIENT") {
        return jsonError("Tasks can only be assigned to an active internal team member.", 400);
      }
      await new AgencyService(ctx.db, ctx.user).assertCapacity(taskAssignee, Number(body.estimatedHours ?? 0));
      values = { title: body.title, description: body.description ?? null, assignedTo: taskAssignee, priority: body.priority, deadline: body.due, status: body.status ?? (body.done ? "Done" : "To Do"), progress: body.done ? 100 : Math.max(0, Math.min(100, Number(body.progress ?? 0))), projectId: body.projectId ?? null, parentTaskId: body.parentTaskId ?? null, recurrenceRule: body.recurrenceRule ?? null, estimatedHours: Number(body.estimatedHours ?? 0), completedAt: body.done ? new Date() : null, createdAt: new Date(), workspaceId: ctx.user.workspaceId };
      break;
    }
    case "users": {
      const createEmail = String(body.email ?? "").trim().toLowerCase();
      const suppliedPassword = String(body.password ?? "");
      const generatedPassword = `${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}!aA7`;
      const invitedPassword = suppliedPassword.length >= 12 ? suppliedPassword : generatedPassword;
      oneTimeTemporaryPassword = invitedPassword;
      if (!createEmail) return jsonError("A valid email is required.");
      const [existingAccount] = await ctx.db.select().from(schema.users).where(sql`lower(trim(${schema.users.email})) = ${createEmail}`).limit(1);
      const invitedValues = { name: body.name, email: createEmail, role: normalizeRole(body.role), passwordHash: await hashPassword(invitedPassword), mustChangePassword: true, phone: body.phone ?? null, department: body.department ?? null, weeklyCapacityHours: Number(body.weeklyCapacityHours ?? 40), joinedAt: new Date(), disabled: false, workspaceId: ctx.user.workspaceId };
      if (existingAccount) {
        if (!existingAccount.disabled) return Response.json({ message: "Email is already in use by another account" }, { status: 400 });
        // Re-inviting a deleted member reactivates the same primary-key record.
        // This preserves relational identity while replacing the old credential
        // with the password supplied by the new invitation.
        const [reactivated] = await ctx.db.update(schema.users).set(invitedValues).where(eq(schema.users.id, existingAccount.id)).returning();
        await ctx.db.delete(schema.sessions).where(eq(schema.sessions.userId, existingAccount.id));
        await ctx.db.insert(schema.activityLogs).values({ workspaceId: ctx.user.workspaceId, userId: ctx.user.id, action: "member_reinvited", entityType: "users", entityId: existingAccount.id, details: auditDetails(request, { email: createEmail }), createdAt: new Date() });
        const { passwordHash: _, ...safeUser } = reactivated;
        return Response.json({ ...safeUser, temporaryPassword: invitedPassword }, { status: 201 });
      }
      values = invitedValues;
      break;
    }
    case "notes":
      values = { clientId: body.clientId, authorId: ctx.user.id, type: body.type ?? "Internal Note", content: body.content, createdAt: new Date(), workspaceId: ctx.user.workspaceId };
      break;
    case "workspaces":
      values = { name: body.name, createdBy: ctx.user.id, createdAt: new Date() };
      break;
    case "notifications":
      values = { userId: ctx.user.role === "ADMIN" ? body.userId ?? ctx.user.id : ctx.user.id, type: body.type, message: body.message, read: false, createdAt: new Date() };
      break;
    case "activity":
    case "dashboard":
      return unauthorized(403);
  }

  let created: any;
  try {
    [created] = await ctx.db.insert(tableByResource[ctx.resource]).values(values!).returning();
  } catch (error) {
    console.error(`[crm] failed to create ${ctx.resource}`, error);
    return jsonError(
      error instanceof Error ? error.message : `Unable to create ${ctx.resource}.`,
      500,
    );
  }

  const createAction = ctx.resource === "clients"
    ? "client_created"
    : ctx.resource === "projects"
      ? "project_created"
      : ctx.resource === "tasks" && created.assignedTo
        ? "task_assigned"
        : "created";

  try {
    await ctx.db.insert(schema.activityLogs).values({
      workspaceId: ctx.user.workspaceId,
      userId: ctx.user.id,
      action: createAction,
      entityType: ctx.resource,
      entityId: created.id,
      clientId: ctx.resource === "clients" ? created.id : created.clientId ?? null,
      projectId: ctx.resource === "projects" ? created.id : created.projectId ?? null,
      details: auditDetails(request, { name: body.name ?? body.title ?? null }),
      createdAt: new Date(),
    });
  } catch (error) {
    console.warn(`[crm] ${ctx.resource} was created but activity logging failed`, error);
  }

  if (ctx.resource === "notes") {
    try {
      await ctx.db.update(schema.clients)
        .set({ lastInteractionAt: new Date() })
        .where(eq(schema.clients.id, created.clientId));
    } catch (error) {
      console.warn("[crm] note was created but client activity timestamp failed", error);
    }
  }

  try {
    const notificationService = new NotificationService(ctx.db);
    if (ctx.resource === "tasks" && created.assignedTo && created.assignedTo !== ctx.user.id) {
      await notificationService.notifyTaskEvent(created.assignedTo, "assigned", created, ctx.user.name);
    }
    if (ctx.resource === "projects" && created.assignedTo && created.assignedTo !== ctx.user.id) {
      await notificationService.notifyProjectEvent(created.assignedTo, "assigned", { id: created.id, title: created.name, status: created.status }, ctx.user.name);
    }
    if (ctx.resource === "clients") {
      await ctx.db.insert(schema.notifications).values({
        userId: ctx.user.id,
        type: "New Client",
        title: "New client added",
        priority: "medium",
        eventId: created.id,
        message: `${created.company} was added.`,
        read: false,
        createdAt: new Date(),
      });
    }
  } catch (error) {
    console.warn(`[crm] ${ctx.resource} was created but notification creation failed`, error);
  }

  if (ctx.resource === "tasks" || ctx.resource === "projects") {
    try {
      const whatsapp = new WhatsAppService(ctx.db);
      const kind = ctx.resource === "tasks" ? "task" : "project";
      const date = created.deadline;
      const whatsappDelivery = await whatsapp.enqueue({
        workspaceId: ctx.user.workspaceId!,
        eventKind: kind,
        eventId: created.id,
        title: ctx.resource === "tasks" ? created.title : created.name,
        eventType: ctx.resource === "tasks" ? "Task" : "Project deadline",
        startsAt: date ? `${date}T17:00:00+01:00` : new Date(),
        description: created.description,
        createdByName: ctx.user.name,
        link: `${new URL(request.url).origin}/#/${ctx.resource}?event=${created.id}`,
        recipientUserIds: created.assignedTo ? [created.assignedTo] : [],
        action: "assigned",
      });
      if (whatsappDelivery.queued) void whatsapp.kick();
    } catch (error) {
      // External notification failures must never roll back a saved CRM record.
      console.warn(`[crm] ${ctx.resource} was created but WhatsApp enqueue failed`, error);
    }
  }
  if (ctx.resource === "users") {
    const { passwordHash: _, ...safeUser } = created;
    return Response.json({ ...safeUser, temporaryPassword: oneTimeTemporaryPassword }, { status: 201 });
  }
  return Response.json(created, { status: 201 });
}

export async function PATCH(request: Request) {
  const ctx = await context(request);
  if ("error" in ctx) return ctx.error;
  const id = Number(ctx.url.searchParams.get("id"));
  if (!id) return jsonError("A numeric id is required.");
  const body = await request.json() as Record<string, unknown>;
  if (body.id !== undefined && Number(body.id) !== id) return jsonError("The staff record ID does not match the requested user.", 400);
  let values: Record<string, unknown>;

  // Never trust an id supplied by the browser: mutation targets must belong to
  // the signed-in workspace, and employees may only update their own tasks.
  const targetTable = tableByResource[ctx.resource] as any;
  const [target] = await ctx.db.select().from(targetTable).where(eq(targetTable.id, id));
  if (!target) return jsonError("Record not found.", 404);
  if ("workspaceId" in target && target.workspaceId !== ctx.user.workspaceId) return unauthorized(403);
  if (ctx.resource === "notifications" && target.userId !== ctx.user.id && ctx.user.role !== "ADMIN") return unauthorized(403);
  if (isEmployeeRole(ctx.user.role) && ctx.resource === "tasks" && target.assignedTo !== ctx.user.id) return unauthorized(403);
  if (isEmployeeRole(ctx.user.role) && ctx.resource === "projects" && target.assignedTo !== ctx.user.id) return unauthorized(403);

  switch (ctx.resource) {
    case "clients":
      values = { name: body.name, company: body.company, phone: body.phone, email: body.email, address: body.address ?? null, service: body.service, status: body.status, leadSource: body.leadSource ?? target.leadSource, lastInteractionAt: new Date(), conversionDate: body.status === "Client" && target.status !== "Client" ? new Date().toISOString().slice(0, 10) : target.conversionDate };
      break;
    case "projects":
      await new AgencyService(ctx.db, ctx.user).assertProjectDependencies(id, String(body.status ?? target.status));
      values = isEmployeeRole(ctx.user.role)
        ? { status: body.status ?? target.status, progress: Math.max(0, Math.min(100, Number(body.progress ?? target.progress))) }
        : {
            name: body.title ?? target.name,
            clientId: body.clientId ?? target.clientId,
            assignedTo: body.ownerId !== undefined ? body.ownerId : target.assignedTo,
            description: body.description !== undefined ? body.description : target.description,
            deadline: body.due ?? target.deadline,
            status: body.status ?? target.status,
            progress: Math.max(0, Math.min(100, Number(body.progress ?? target.progress))),
            budgetAmount: body.budgetAmount ?? target.budgetAmount,
            spentAmount: body.spentAmount ?? target.spentAmount,
          };
      break;
    case "tasks":
      const status = typeof body.done === "boolean" ? (body.done ? "Done" : String(body.status === "Done" ? "To Do" : body.status ?? "To Do")) : String(body.status ?? "To Do");
      const requestedAssignee = body.assignedTo !== undefined ? Number(body.assignedTo) || target.assignedTo : target.assignedTo;
      const assignee = canAssignTasksToOthers(ctx.user.role) ? requestedAssignee : ctx.user.id;
      if (assignee) {
        const [assigneeUser] = await ctx.db.select().from(schema.users).where(eq(schema.users.id, assignee)).limit(1);
        if (!assigneeUser || assigneeUser.disabled || normalizeRole(assigneeUser.role) === "CLIENT") {
          return jsonError("Tasks can only be assigned to an active internal team member.", 400);
        }
      }
      const taskService = new AgencyService(ctx.db, ctx.user);
      await taskService.assertTaskDependencies(id, status);
      await taskService.assertCapacity(assignee, Number(body.estimatedHours ?? target.estimatedHours ?? 0), id);
      // Employees may fully manage tasks assigned to themselves, but cannot
      // reassign them to another user. Management keeps the normal assignment
      // controls.
      values = {
        title: body.title ?? target.title,
        description: body.description !== undefined ? body.description : target.description,
        assignedTo: assignee,
        priority: body.priority ?? target.priority,
        deadline: body.due ?? target.deadline,
        status,
        progress: status === "Done" ? 100 : Math.max(0, Math.min(100, Number(body.progress ?? target.progress ?? 0))),
        projectId: body.projectId !== undefined ? body.projectId : target.projectId,
        parentTaskId: body.parentTaskId !== undefined ? body.parentTaskId : target.parentTaskId,
        recurrenceRule: body.recurrenceRule !== undefined ? body.recurrenceRule : target.recurrenceRule,
        estimatedHours: Number(body.estimatedHours ?? target.estimatedHours ?? 0),
        completedAt: status === "Done" ? new Date() : null,
      };
      break;
    case "users":
      const updateEmail = String(body.email ?? target.email ?? "").trim().toLowerCase();
      const [emailConflict] = await ctx.db.select({ id: schema.users.id }).from(schema.users).where(and(sql`lower(trim(${schema.users.email})) = ${updateEmail}`, ne(schema.users.id, id))).limit(1);
      if (emailConflict) return Response.json({ message: "Email is already in use by another account" }, { status: 400 });
      values = { name: body.name, email: updateEmail, role: body.role, phone: body.phone ?? null, department: body.department ?? null, weeklyCapacityHours: Number(body.weeklyCapacityHours ?? target.weeklyCapacityHours ?? 40), disabled: body.disabled ?? false, workspaceId: body.workspaceId ?? ctx.user.workspaceId };
      break;
    case "notes":
      values = { type: body.type, content: body.content };
      break;
    case "workspaces":
      values = { name: body.name };
      break;
    case "notifications":
      values = { read: body.read };
      break;
    case "activity":
    case "dashboard":
      return unauthorized(403);
  }

  const table = tableByResource[ctx.resource] as any;
  const [updated] = await ctx.db.update(table).set(values!).where(eq(table.id, id)).returning();
  if (!updated) return jsonError("Record not found.", 404);
  const auditAction = ctx.resource === "users" && body.role && body.role !== target.role ? "permission_changed"
    : ctx.resource === "clients" ? "client_updated"
    : ctx.resource === "projects" ? "project_updated"
    : ctx.resource === "tasks" && updated.status === "Done" && target.status !== "Done" ? "task_completed"
    : "updated";
  await ctx.db.insert(schema.activityLogs).values({ workspaceId: ctx.user.workspaceId, userId: ctx.user.id, action: auditAction, entityType: ctx.resource, entityId: id, clientId: ctx.resource === "clients" ? id : updated.clientId ?? null, projectId: ctx.resource === "projects" ? id : updated.projectId ?? null, details: auditDetails(request, { before: target, after: updated }), createdAt: new Date() });
  if (ctx.resource === "tasks" && updated.projectId) await new AgencyService(ctx.db, ctx.user).recalculateProject(updated.projectId);
  const notificationService = new NotificationService(ctx.db);
  if (ctx.resource === "projects") {
    if (updated.assignedTo && updated.assignedTo !== target.assignedTo && updated.assignedTo !== ctx.user.id) {
      await notificationService.notifyProjectEvent(updated.assignedTo, "assigned", { id: updated.id, title: updated.name, status: updated.status }, ctx.user.name).catch(error => console.warn("Unable to send project assignment notification.", error));
    }
    if (updated.status !== target.status && updated.assignedTo && updated.assignedTo !== ctx.user.id) {
      await notificationService.notifyProjectEvent(updated.assignedTo, "status_changed", { id: updated.id, title: updated.name, status: updated.status }, ctx.user.name).catch(error => console.warn("Unable to send project status notification.", error));
    }
  }
  if (ctx.resource === "tasks") {
    if (updated.assignedTo && updated.assignedTo !== target.assignedTo && updated.assignedTo !== ctx.user.id) {
      await notificationService.notifyTaskEvent(updated.assignedTo, "reassigned", updated, ctx.user.name).catch(error => console.warn("Unable to send task assignment notification.", error));
    }
    if ((updated.status !== target.status || updated.progress !== target.progress) && updated.assignedTo && updated.assignedTo !== ctx.user.id) {
      await notificationService.notifyTaskEvent(updated.assignedTo, updated.status === "Done" ? "completed" : "updated", updated, ctx.user.name).catch(error => console.warn("Unable to send task update notification.", error));
    }
    if (updated.status !== target.status || updated.progress !== target.progress) {
      const managers = await ctx.db.select().from(schema.users);
      const reviewers = managers.filter((member: any) => !member.disabled && member.id !== ctx.user.id && isManagementRole(normalizeRole(member.role) as any));
      for (const reviewer of reviewers) {
        await notificationService.notifyTaskEvent(reviewer.id, updated.status === "Done" ? "completed" : "updated", updated, ctx.user.name).catch(error => console.warn("Unable to send task reviewer notification.", error));
      }
    }
  }
  if (ctx.resource === "tasks" && updated.status === "Done" && target.status !== "Done") {
    if (updated.recurrenceRule && updated.deadline && /^\d{4}-\d{2}-\d{2}$/.test(updated.deadline)) {
      const next = new Date(`${updated.deadline}T12:00:00Z`);
      if (updated.recurrenceRule === "daily") next.setUTCDate(next.getUTCDate() + 1);
      else if (updated.recurrenceRule === "weekly") next.setUTCDate(next.getUTCDate() + 7);
      else if (updated.recurrenceRule === "monthly") next.setUTCMonth(next.getUTCMonth() + 1);
      if (["daily", "weekly", "monthly"].includes(updated.recurrenceRule)) {
        const [recurring] = await ctx.db.insert(schema.tasks).values({ title: updated.title, description: updated.description, assignedTo: updated.assignedTo, priority: updated.priority, deadline: next.toISOString().slice(0, 10), status: "To Do", progress: 0, projectId: updated.projectId, recurrenceRule: updated.recurrenceRule, estimatedHours: updated.estimatedHours, createdAt: new Date(), workspaceId: ctx.user.workspaceId }).returning();
        if (recurring.assignedTo && recurring.assignedTo !== ctx.user.id) {
          await notificationService.notifyTaskEvent(recurring.assignedTo, "assigned", recurring, ctx.user.name).catch(error => console.warn("Unable to send recurring task notification.", error));
        }
      }
    }
  }
  return Response.json(updated);
}

export async function DELETE(request: Request) {
  const ctx = await context(request);
  if ("error" in ctx) return ctx.error;
  if (ctx.resource === "activity") {
    if (!canManageActivityLogs(ctx.user)) return unauthorized(403);
    const all = ctx.url.searchParams.get("all") === "true";
    const activityId = Number(ctx.url.searchParams.get("id"));
    if (all) {
      await ctx.db.delete(schema.activityLogs).where(eq(schema.activityLogs.workspaceId, ctx.user.workspaceId!));
      return Response.json({ deleted: "all", remaining: 0 });
    }
    if (!activityId) return jsonError("A numeric id is required.");
    const [activity] = await ctx.db.select().from(schema.activityLogs).where(and(eq(schema.activityLogs.id, activityId), eq(schema.activityLogs.workspaceId, ctx.user.workspaceId!)));
    if (!activity) return jsonError("Activity not found.", 404);
    await ctx.db.delete(schema.activityLogs).where(eq(schema.activityLogs.id, activityId));
    return new Response(null, { status: 204 });
  }
  const id = Number(ctx.url.searchParams.get("id"));
  if (!id) return jsonError("A numeric id is required.");
  const targetTable = tableByResource[ctx.resource] as any;
  const [target] = await ctx.db.select().from(targetTable).where(eq(targetTable.id, id));
  if (!target) return jsonError("Record not found.", 404);
  if ("workspaceId" in target && target.workspaceId !== ctx.user.workspaceId) return unauthorized(403);
  if (ctx.resource === "notifications" && target.userId !== ctx.user.id && ctx.user.role !== "ADMIN") return unauthorized(403);
  if (isEmployeeRole(ctx.user.role) && ctx.resource === "tasks" && target.assignedTo !== ctx.user.id) return unauthorized(403);

  if (ctx.resource === "projects") {
    // A project can be referenced by operational and historical records.
    // Preserve useful history by detaching nullable references, and remove only
    // project-owned records that have no meaning without the project itself.
    // This prevents D1 foreign-key failures while avoiding destructive cascades
    // into tasks, files, invoices, meetings, or the audit log.
    await ctx.db.update(schema.tasks).set({ projectId: null }).where(eq(schema.tasks.projectId, id));
    await ctx.db.update(schema.files).set({ projectId: null }).where(eq(schema.files.projectId, id));
    await ctx.db.update(schema.activityLogs).set({ projectId: null }).where(eq(schema.activityLogs.projectId, id));
    await ctx.db.update(schema.invoices).set({ projectId: null }).where(eq(schema.invoices.projectId, id));
    await ctx.db.update(schema.meetings).set({ projectId: null }).where(eq(schema.meetings.projectId, id));

    await ctx.db.delete(schema.projectComments).where(eq(schema.projectComments.projectId, id));
    await ctx.db.delete(schema.milestones).where(eq(schema.milestones.projectId, id));
    await ctx.db.delete(schema.projectDependencies).where(or(
      eq(schema.projectDependencies.projectId, id),
      eq(schema.projectDependencies.dependsOnProjectId, id),
    ));
  }

  if (ctx.resource === "clients") {
    await ctx.db.delete(schema.notes).where(eq(schema.notes.clientId, id));
    await ctx.db.delete(schema.files).where(eq(schema.files.clientId, id));
    await ctx.db.delete(schema.projects).where(eq(schema.projects.clientId, id));
  }
  if (ctx.resource === "users") {
    if (target.id === ctx.user.id) return jsonError("You cannot delete your own active account.", 409);
    if (normalizeRole(target.role) === "ADMIN") return jsonError("Administrator accounts cannot be deleted.", 409);
    // Preserve business records while removing every user foreign-key
    // reference that would otherwise block the staff deletion.
    await ctx.db.update(schema.projects).set({ assignedTo: null }).where(eq(schema.projects.assignedTo, id));
    await ctx.db.update(schema.tasks).set({ assignedTo: null }).where(eq(schema.tasks.assignedTo, id));
    await ctx.db.update(schema.notes).set({ authorId: null }).where(eq(schema.notes.authorId, id));
    await ctx.db.update(schema.files).set({ uploadedBy: null }).where(eq(schema.files.uploadedBy, id));
    await ctx.db.update(schema.files).set({ assignedTo: null }).where(eq(schema.files.assignedTo, id));
    await ctx.db.update(schema.files).set({ approvedBy: null }).where(eq(schema.files.approvedBy, id));
    await ctx.db.update(schema.activityLogs).set({ userId: null }).where(eq(schema.activityLogs.userId, id));
    await ctx.db.update(schema.projectComments).set({ authorId: null }).where(eq(schema.projectComments.authorId, id));
    await ctx.db.update(schema.fileVersions).set({ createdBy: null }).where(eq(schema.fileVersions.createdBy, id));
    await ctx.db.update(schema.fileApprovals).set({ actionBy: null }).where(eq(schema.fileApprovals.actionBy, id));
    await ctx.db.update(schema.fileComments).set({ authorId: null }).where(eq(schema.fileComments.authorId, id));
    await ctx.db.update(schema.fileShares).set({ createdBy: null }).where(eq(schema.fileShares.createdBy, id));
    await ctx.db.update(schema.leads).set({ ownerId: null }).where(eq(schema.leads.ownerId, id));
    await ctx.db.update(schema.proposals).set({ createdBy: null }).where(eq(schema.proposals.createdBy, id));
    await ctx.db.update(schema.payments).set({ recordedBy: null }).where(eq(schema.payments.recordedBy, id));
    await ctx.db.update(schema.meetings).set({ organizerId: null }).where(eq(schema.meetings.organizerId, id));
    await ctx.db.delete(schema.calendarEventAttendees).where(eq(schema.calendarEventAttendees.userId, id));
    await ctx.db.delete(schema.notifications).where(eq(schema.notifications.userId, id));
    await ctx.db.delete(schema.workspaceMembers).where(eq(schema.workspaceMembers.userId, id));
    await ctx.db.delete(schema.sessions).where(eq(schema.sessions.userId, id));
    await ctx.db.delete(schema.messages).where(eq(schema.messages.senderId, id));
    // Staff deletion is an authentication soft-delete. Keeping the row makes
    // its primary key and unique email authoritative; a later invitation can
    // safely reactivate this exact identity instead of creating a duplicate.
    await ctx.db.update(schema.users).set({ disabled: true, lastLogin: null, lastActivity: null }).where(eq(schema.users.id, id));
    await ctx.db.insert(schema.activityLogs).values({ workspaceId: ctx.user.workspaceId, userId: ctx.user.id, action: "member_deleted", entityType: "users", entityId: id, details: auditDetails(request, { name: target.name, email: String(target.email).trim().toLowerCase() }), createdAt: new Date() });
    return new Response(null, { status: 204 });
  }
  if (ctx.resource === "workspaces") {
    if (String(target.name).trim().toLowerCase() === "amana digital") return jsonError("The main Amana Digital workspace cannot be deleted.", 409);
    if (target.id === ctx.user.workspaceId) return jsonError("Switch to another workspace before deleting the active workspace.", 409);
    const fallbackWorkspaceId = ctx.user.workspaceId;
    await ctx.db.delete(schema.whatsappJobs).where(eq(schema.whatsappJobs.workspaceId, id));
    await ctx.db.delete(schema.whatsappSettings).where(eq(schema.whatsappSettings.workspaceId, id));
    // Preserve agency records by moving them to the administrator's active
    // workspace before removing the obsolete container. This avoids orphaned
    // clients, projects, media, messages, invoices, or audit history.
    const workspaceTables = [
      schema.users, schema.messages, schema.clients, schema.projects, schema.tasks,
      schema.notes, schema.workspaceMembers, schema.activityLogs, schema.projectComments,
      schema.invoices, schema.files, schema.fileVersions, schema.fileTags,
      schema.fileApprovals, schema.fileComments, schema.fileShares, schema.milestones,
      schema.projectDependencies, schema.taskDependencies, schema.leads, schema.proposals,
      schema.payments, schema.meetings, schema.calendarEventAttendees,
    ];
    for (const workspaceTable of workspaceTables) {
      await ctx.db.update(workspaceTable).set({ workspaceId: fallbackWorkspaceId }).where(eq(workspaceTable.workspaceId, id));
    }
  }

  const table = tableByResource[ctx.resource] as any;
  await ctx.db.delete(table).where(eq(table.id, id));
  await ctx.db.insert(schema.activityLogs).values({ workspaceId: ctx.user.workspaceId, userId: ctx.user.id, action: "deleted", entityType: ctx.resource, entityId: id, details: auditDetails(request, { name: target.name ?? target.title ?? null }), createdAt: new Date() });
  return new Response(null, { status: 204 });
}
