import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { canViewAllProjects, isEmployeeRole, isManagementRole, type AuthUser } from "@/lib/auth";
import { WorkspaceRepository } from "@/lib/repositories/agency-repository";
import { CalendarService } from "@/lib/services/calendar-service";

const DAY = 86_400_000;
const isoDay = (value: string | null) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59`).getTime() : null;

export class AgencyService {
  readonly repo: WorkspaceRepository;
  constructor(private readonly db: any, readonly user: AuthUser) {
    if (!user.workspaceId) throw new Error("A workspace is required.");
    this.repo = new WorkspaceRepository(db, user.workspaceId);
  }

  async dashboard() {
    const [clients, projects, tasks, invoices, users, activity, calendarEvents] = await Promise.all([
      this.repo.list(schema.clients), this.repo.list(schema.projects), this.repo.list(schema.tasks),
      this.repo.list(schema.invoices), this.repo.list(schema.users), this.repo.list(schema.activityLogs),
      new CalendarService(this.db, this.user).list(),
    ]);
    const visibleProjects = this.visibleProjects(projects, tasks);
    const visibleTasks = this.visibleTasks(tasks);
    const visibleClientIds = new Set(visibleProjects.map((project: any) => project.clientId).filter(Boolean));
    const visibleClients = clients.filter((client: any) =>
      this.user.role === "CLIENT" ? client.id === this.user.clientId
        : isEmployeeRole(this.user.role) ? visibleClientIds.has(client.id)
        : true,
    );
    const visibleActivity = isManagementRole(this.user.role)
      ? activity
      : activity.filter((row: any) => row.userId === this.user.id);
    const financialInvoices = isManagementRole(this.user.role) ? invoices : [];
    const now = Date.now();
    const paidRevenue = financialInvoices.filter((row: any) => row.status === "Paid").reduce((sum: number, row: any) => sum + row.amount, 0);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthlyRevenue = financialInvoices.filter((row: any) => row.status === "Paid" && (row.paidAt ? new Date(row.paidAt).toISOString().startsWith(monthPrefix) : String(row.issuedDate ?? "").startsWith(monthPrefix))).reduce((sum: number, row: any) => sum + row.amount, 0);
    const outstandingAmount = financialInvoices.filter((row: any) => ["Sent", "Overdue"].includes(row.status)).reduce((sum: number, row: any) => sum + row.amount, 0);
    const overdueAmount = financialInvoices.filter((row: any) => row.status === "Overdue").reduce((sum: number, row: any) => sum + row.amount, 0);
    const upcomingDeadlines = visibleProjects.filter((row: any) => {
      const due = isoDay(row.deadline);
      return due && due >= now && due <= now + 7 * DAY && row.status !== "Completed";
    }).sort((a: any, b: any) => (isoDay(a.deadline) ?? 0) - (isoDay(b.deadline) ?? 0)).slice(0, 5);
    const dueToday = new Date().toISOString().slice(0, 10);
    const workload = (isManagementRole(this.user.role) ? users.filter((member: any) => member.role !== "CLIENT") : users.filter((member: any) => member.id === this.user.id)).map((member: any) => {
      const memberTasks = visibleTasks.filter((task: any) => task.assignedTo === member.id);
      const openTasks = memberTasks.filter((task: any) => task.status !== "Done");
      const assignedHours = openTasks.reduce((sum: number, task: any) => sum + Number(task.estimatedHours || 0), 0);
      const completedHours = memberTasks.filter((task: any) => task.status === "Done").reduce((sum: number, task: any) => sum + Number(task.estimatedHours || 0), 0);
      const capacityHours = member.weeklyCapacityHours ?? 40;
      const utilization = Math.round(assignedHours / Math.max(capacityHours, 1) * 100);
      return { userId: member.id, name: member.name, assignedTasks: openTasks.length, assignedHours, completedHours, remainingHours: Math.max(capacityHours - assignedHours, 0), capacityHours, utilization, loadStatus: utilization > 100 ? "Overloaded" : utilization < 60 ? "Underloaded" : "Normal" };
    });
    const statusCounts = visibleProjects.reduce((counts: Record<string, number>, project: any) => ({ ...counts, [project.status]: (counts[project.status] ?? 0) + 1 }), {});
    const clientGrowth = Array.from({ length: 6 }, (_, offset) => {
      const date = new Date(); date.setUTCMonth(date.getUTCMonth() - (5 - offset));
      const key = date.toISOString().slice(0, 7);
      return { month: date.toLocaleString("en", { month: "short" }), count: visibleClients.filter((client: any) => new Date(client.createdAt).toISOString().startsWith(key)).length };
    });
    const activityUsers = new Map(users.map((member: any) => [member.id, member.name]));
    return {
      totalClients: visibleClients.length,
      totalProjects: visibleProjects.length,
      activeProjects: visibleProjects.filter((row: any) => row.status === "In Progress").length,
      completedProjects: visibleProjects.filter((row: any) => row.status === "Completed").length,
      delayedProjects: visibleProjects.filter((row: any) => (isoDay(row.deadline) ?? Infinity) < now && row.status !== "Completed").length,
      totalTasks: visibleTasks.length,
      pendingTasks: visibleTasks.filter((row: any) => row.status !== "Done").length,
      revenue: paidRevenue,
      monthlyRevenue,
      outstandingAmount,
      overdueAmount,
      completion: visibleProjects.length ? Math.round(visibleProjects.reduce((sum: number, row: any) => sum + row.progress, 0) / visibleProjects.length) : 0,
      upcomingDeadlines,
      tasksDueToday: visibleTasks.filter((row: any) => row.deadline === dueToday && row.status !== "Done"),
      teamWorkload: workload,
      projectStatusCounts: statusCounts,
      clientGrowth,
      recentInvoices: financialInvoices.sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5),
      overdueProjects: visibleProjects.filter((row: any) => (isoDay(row.deadline) ?? Infinity) < now && row.status !== "Completed"),
      upcomingEvents: calendarEvents.filter((event: any) => +new Date(event.startsAt) >= now).slice(0, 5),
      recentActivity: visibleActivity.sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 8).map((row: any) => ({ ...row, userName: activityUsers.get(row.userId) ?? "System" })),
      conversionRate: visibleClients.length ? Math.round(visibleClients.filter((client: any) => ["Won", "Client"].includes(client.status)).length / visibleClients.length * 100) : 0,
    };
  }

  visibleProjects(rows: any[], tasks: any[] = []) {
    const involvedProjectIds = new Set(tasks.filter(task => task.assignedTo === this.user.id && task.projectId).map(task => task.projectId));
    return rows.filter(row => this.user.role === "CLIENT"
      ? row.clientId === this.user.clientId
      : canViewAllProjects(this.user) || row.assignedTo === this.user.id || involvedProjectIds.has(row.id));
  }

  visibleTasks(rows: any[]) {
    return rows.filter(row => !isEmployeeRole(this.user.role) || row.assignedTo === this.user.id);
  }

  async recalculateProject(projectId: number) {
    const workspaceId = this.user.workspaceId!;
    const projectTasks = await this.db.select().from(schema.tasks).where(and(eq(schema.tasks.projectId, projectId), eq(schema.tasks.workspaceId, workspaceId)));
    const projectMilestones = await this.db.select().from(schema.milestones).where(and(eq(schema.milestones.projectId, projectId), eq(schema.milestones.workspaceId, workspaceId)));
    const progress = projectTasks.length ? Math.round(projectTasks.filter((task: any) => task.status === "Done").length / projectTasks.length * 100) : 0;
    const allMilestonesDone = projectMilestones.length > 0 && projectMilestones.every((item: any) => item.status === "Completed");
    const allTasksDone = projectTasks.length > 0 && projectTasks.every((item: any) => item.status === "Done");
    const complete = allMilestonesDone || allTasksDone || progress === 100;
    const [before] = await this.repo.find(schema.projects, projectId);
    const [project] = await this.repo.update(schema.projects, projectId, { progress: complete ? 100 : progress, ...(complete ? { status: "Completed" } : {}) });
    if (project && complete && before?.status !== "Completed") await this.repo.log(this.user.id, "project_completed", "projects", projectId, { progress: 100 }, { clientId: project.clientId, projectId });
    return project;
  }

  async assertTaskDependencies(taskId: number, nextStatus: string) {
    if (!["In Progress", "Review", "Done"].includes(nextStatus)) return;
    const dependencies = await this.repo.list(schema.taskDependencies);
    const requiredIds = dependencies.filter((row: any) => row.taskId === taskId).map((row: any) => row.dependsOnTaskId);
    if (!requiredIds.length) return;
    const tasks = await this.repo.list(schema.tasks);
    const blockers = tasks.filter((task: any) => requiredIds.includes(task.id) && task.status !== "Done");
    if (blockers.length) throw new Error(`Complete dependencies first: ${blockers.map((task: any) => task.title).join(", ")}.`);
  }

  async assertProjectDependencies(projectId: number, nextStatus: string) {
    if (!["In Progress", "Review", "Completed"].includes(nextStatus)) return;
    const dependencies = await this.repo.list(schema.projectDependencies);
    const requiredIds = dependencies.filter((row: any) => row.projectId === projectId).map((row: any) => row.dependsOnProjectId);
    if (!requiredIds.length) return;
    const projects = await this.repo.list(schema.projects);
    const blockers = projects.filter((project: any) => requiredIds.includes(project.id) && project.status !== "Completed");
    if (blockers.length) throw new Error(`Complete project dependencies first: ${blockers.map((project: any) => project.name).join(", ")}.`);
  }

  async assertCapacity(assignedTo: number | null, estimatedHours: number, excludingTaskId?: number) {
    if (!assignedTo || estimatedHours <= 0) return;
    const [member] = await this.repo.find(schema.users, assignedTo);
    if (!member) throw new Error("Assignee is not a member of this workspace.");
    const allTasks = await this.repo.list(schema.tasks);
    const allocated = allTasks.filter((task: any) => task.assignedTo === assignedTo && task.status !== "Done" && task.id !== excludingTaskId).reduce((sum: number, task: any) => sum + Number(task.estimatedHours || 0), 0);
    if (allocated + estimatedHours > (member.weeklyCapacityHours ?? 40)) throw new Error(`${member.name} exceeds weekly capacity (${allocated + estimatedHours}/${member.weeklyCapacityHours ?? 40} hours).`);
  }

  async runAutomations() {
    const [tasks, projects, invoices, calendarEvents, attendees] = await Promise.all([this.repo.list(schema.tasks), this.repo.list(schema.projects), this.repo.list(schema.invoices), this.repo.list(schema.meetings), this.repo.list(schema.calendarEventAttendees)]);
    const usersToNotify = new Map<number, { type: string; message: string }[]>();
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + DAY).toISOString().slice(0, 10);
    for (const task of tasks) {
      if (!task.assignedTo || task.status === "Done") continue;
      if (task.deadline === tomorrow) (usersToNotify.get(task.assignedTo) ?? usersToNotify.set(task.assignedTo, []).get(task.assignedTo)!).push({ type: "Task Due Tomorrow", message: `${task.title} is due tomorrow.` });
      if (task.deadline && task.deadline < today) (usersToNotify.get(task.assignedTo) ?? usersToNotify.set(task.assignedTo, []).get(task.assignedTo)!).push({ type: "Overdue Task", message: `${task.title} is overdue.` });
    }
    for (const project of projects) {
      const due = isoDay(project.deadline);
      const health = project.status === "Completed" ? "On Track" : due && due < Date.now() ? "Delayed" : due && due < Date.now() + 3 * DAY && project.progress < 80 ? "At Risk" : "On Track";
      if (health !== project.health) {
        await this.repo.update(schema.projects, project.id, { health });
        if (health === "Delayed" && project.assignedTo) (usersToNotify.get(project.assignedTo) ?? usersToNotify.set(project.assignedTo, []).get(project.assignedTo)!).push({ type: "Project Delayed", message: `${project.name} is delayed.` });
      }
    }
    for (const invoice of invoices) {
      if (invoice.status === "Sent" && invoice.dueDate && invoice.dueDate < today) {
        await this.repo.update(schema.invoices, invoice.id, { status: "Overdue" });
        await this.repo.log(this.user.id, "invoice_overdue", "invoices", invoice.id, { dueDate: invoice.dueDate }, { clientId: invoice.clientId, projectId: invoice.projectId });
      }
    }
    for (const event of calendarEvents) {
      if (!event.reminderSent && event.reminderAt && +new Date(event.reminderAt) <= Date.now() && +new Date(event.endsAt) >= Date.now()) {
        const recipientIds = [...new Set([event.organizerId, ...attendees.filter((row: any) => row.eventId === event.id).map((row: any) => row.userId)].filter(Boolean))] as number[];
        for (const userId of recipientIds) (usersToNotify.get(userId) ?? usersToNotify.set(userId, []).get(userId)!).push({ type: "Calendar Reminder", message: `${event.title} starts ${new Date(event.startsAt).toLocaleString()}.` });
        await this.repo.update(schema.meetings, event.id, { reminderSent: true });
      }
    }
    let created = 0;
    for (const [userId, items] of usersToNotify) for (const item of items) {
      const existing = await this.db.select().from(schema.notifications).where(and(eq(schema.notifications.userId, userId), eq(schema.notifications.type, item.type), eq(schema.notifications.message, item.message)));
      if (!existing.length) { await this.db.insert(schema.notifications).values({ userId, ...item, read: false, createdAt: new Date() }); created++; }
    }
    const { WhatsAppService } = await import("@/lib/services/whatsapp-service");
    const whatsapp = await new WhatsAppService(this.db).processQueue();
    return { notificationsCreated: created, whatsapp };
  }
}
