import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { AuthUser } from "@/lib/auth";
import { WorkspaceRepository } from "@/lib/repositories/agency-repository";
import { SmsService } from "@/lib/services/sms-service";
import { EmailService } from "@/lib/services/email-service";
import { WhatsAppService } from "@/lib/services/whatsapp-service";

export type UnifiedCalendarEvent = {
  id: string;
  sourceId: number;
  source: "calendar" | "task" | "project";
  type: "Meeting" | "Call" | "Follow-up" | "Team Event" | "Task" | "Project";
  title: string;
  startsAt: string;
  endsAt: string;
  clientId: number | null;
  projectId: number | null;
  location?: string | null;
  notes?: string | null;
  reminderAt?: string | null;
  attendeeIds: number[];
  readOnly: boolean;
};

const deadlineTime = (day: string) => `${day}T17:00:00.000Z`;

export class CalendarService {
  readonly repo: WorkspaceRepository;
  constructor(private readonly db: any, readonly user: AuthUser) {
    if (!user.workspaceId) throw new Error("A workspace is required.");
    this.repo = new WorkspaceRepository(db, user.workspaceId);
  }

  /** SMS delivery is best-effort and must never undo an already saved event. */
  private async notifySms(action: "created" | "updated" | "cancelled", event: any, attendeeIds: number[]) {
    try {
      return await new SmsService(this.db).notifyCalendarEvent(this.user.workspaceId!, action, event, attendeeIds);
    } catch (error) {
      return { skipped: false, sent: 0, failed: 1, invalid: 0, results: [], error: error instanceof Error ? error.message : "SMS dispatch failed" };
    }
  }

  /** Email delivery is best-effort and must never undo an already saved event. */
  private async notifyEmail(action: "created" | "updated" | "cancelled", event: any, attendeeIds: number[]) {
    try {
      return await new EmailService(this.db).notifyCalendarEvent(this.user.workspaceId!, action, event, attendeeIds);
    } catch (error) {
      return { skipped: false, sent: 0, failed: 1, invalid: 0, results: [], error: error instanceof Error ? error.message : "Email dispatch failed" };
    }
  }

  private toUnifiedEvent(event: any, attendeeIds: number[]): UnifiedCalendarEvent {
    return {
      id: `calendar-${event.id}`,
      sourceId: event.id,
      source: "calendar",
      type: event.eventType,
      title: event.title,
      startsAt: new Date(event.startsAt).toISOString(),
      endsAt: new Date(event.endsAt).toISOString(),
      clientId: event.clientId ?? null,
      projectId: event.projectId ?? null,
      location: event.location ?? null,
      notes: event.notes ?? null,
      reminderAt: event.reminderAt ? new Date(event.reminderAt).toISOString() : null,
      attendeeIds,
      readOnly: false,
    };
  }

  async list(): Promise<UnifiedCalendarEvent[]> {
    const workspaceId = this.user.workspaceId!;

    // Read each calendar source explicitly from the active workspace. This
    // avoids stale/partial aggregation and guarantees that persisted meetings
    // are returned alongside task and project deadlines.
    const [events, attendees, tasks, projects] = await Promise.all([
      this.db.select().from(schema.meetings).where(eq(schema.meetings.workspaceId, workspaceId)),
      this.db.select().from(schema.calendarEventAttendees).where(eq(schema.calendarEventAttendees.workspaceId, workspaceId)),
      this.db.select().from(schema.tasks).where(eq(schema.tasks.workspaceId, workspaceId)),
      this.db.select().from(schema.projects).where(eq(schema.projects.workspaceId, workspaceId)),
    ]);

    const canViewAll = ["ADMIN", "PROJECT_MANAGER"].includes(this.user.role);

    // Calendar meetings/events are workspace-wide for internal staff. Client
    // accounts only see client-linked meetings. Task/project deadlines retain
    // their existing assignment visibility rules.
    const visibleEvents = events.filter((event: any) =>
      this.user.role !== "CLIENT" || event.clientId === this.user.clientId,
    );
    const visibleTasks = tasks.filter((task: any) =>
      Boolean(task.deadline) &&
      this.user.role !== "CLIENT" &&
      (canViewAll || task.assignedTo === this.user.id),
    );
    const visibleProjects = projects.filter((project: any) =>
      Boolean(project.deadline) &&
      (canViewAll || (
        this.user.role === "CLIENT"
          ? project.clientId === this.user.clientId
          : project.assignedTo === this.user.id
      )),
    );

    const unified: UnifiedCalendarEvent[] = [
      ...visibleEvents.map((event: any) => ({
        id: `calendar-${event.id}`,
        sourceId: event.id,
        source: "calendar" as const,
        type: (["Meeting", "Call", "Follow-up", "Team Event"].includes(String(event.eventType))
          ? event.eventType
          : "Meeting") as UnifiedCalendarEvent["type"],
        title: event.title,
        startsAt: new Date(event.startsAt).toISOString(),
        endsAt: new Date(event.endsAt).toISOString(),
        clientId: event.clientId ?? null,
        projectId: event.projectId ?? null,
        location: event.location ?? null,
        notes: event.notes ?? null,
        reminderAt: event.reminderAt ? new Date(event.reminderAt).toISOString() : null,
        attendeeIds: attendees
          .filter((row: any) => row.eventId === event.id)
          .map((row: any) => row.userId),
        readOnly: !(this.user.role === "ADMIN" || event.organizerId === this.user.id),
      })),
      ...visibleTasks.map((task: any) => ({
        id: `task-${task.id}`,
        sourceId: task.id,
        source: "task" as const,
        type: "Task" as const,
        title: task.title,
        startsAt: deadlineTime(task.deadline),
        endsAt: deadlineTime(task.deadline),
        clientId: null,
        projectId: task.projectId ?? null,
        attendeeIds: task.assignedTo ? [task.assignedTo] : [],
        readOnly: true,
      })),
      ...visibleProjects.map((project: any) => ({
        id: `project-${project.id}`,
        sourceId: project.id,
        source: "project" as const,
        type: "Project" as const,
        title: project.name,
        startsAt: deadlineTime(project.deadline),
        endsAt: deadlineTime(project.deadline),
        clientId: project.clientId ?? null,
        projectId: project.id,
        attendeeIds: project.assignedTo ? [project.assignedTo] : [],
        readOnly: true,
      })),
    ];

    return unified.sort(
      (a, b) => +new Date(a.startsAt) - +new Date(b.startsAt),
    );
  }

  async create(values: Record<string, any>) {
    const title = String(values.title ?? "").trim();
    const startsAt = new Date(String(values.startsAt ?? ""));
    const endsAt = new Date(String(values.endsAt ?? ""));

    if (!title) throw new Error("Event title is required.");
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new Error("A valid start and end date are required.");
    }
    if (endsAt <= startsAt) {
      throw new Error("The event end time must be after its start time.");
    }

    const attendeeIds = [...new Set((values.attendeeIds ?? []).map(Number).filter(Boolean))] as number[];
    for (const userId of attendeeIds) {
      const [member] = await this.repo.find(schema.users, userId);
      if (!member) throw new Error("An attendee does not belong to this workspace.");
    }
    const [created] = await this.repo.create(schema.meetings, {
      organizerId: this.user.id,
      title,
      eventType: values.eventType ?? "Meeting",
      startsAt,
      endsAt,
      clientId: Number(values.clientId) || null,
      projectId: Number(values.projectId) || null,
      location: String(values.location ?? "").trim() || null,
      notes: String(values.notes ?? "").trim() || null,
      reminderAt: values.reminderAt ? new Date(values.reminderAt) : null,
      reminderSent: false,
      createdAt: new Date(),
    });
    for (const userId of attendeeIds) {
      await this.repo.create(schema.calendarEventAttendees, { eventId: created.id, userId, responseStatus: "Pending" });
    }
    await this.repo.log(this.user.id, "calendar_event_created", "meetings", created.id, { title: created.title, attendeeIds }, { clientId: created.clientId, projectId: created.projectId });
    const { NotificationService } = await import("@/lib/services/notification-service");
    const inAppNotifications = await new NotificationService(this.db).notifyCalendarRecipients(this.user.workspaceId!, "created", created, attendeeIds);
    const whatsapp = new WhatsAppService(this.db);
    const whatsappDelivery = await whatsapp.enqueue({
      workspaceId: this.user.workspaceId!, eventKind: "calendar", eventId: created.id,
      title: created.title, eventType: created.eventType, startsAt: created.startsAt,
      location: created.location, description: created.notes, createdByName: this.user.name,
      link: `${String(values.crmOrigin || "").replace(/\/$/, "")}/#/calendar?event=${created.id}`,
      recipientUserIds: attendeeIds,
      action: "created",
    });
    if (whatsappDelivery.queued) void whatsapp.kick();
    // Dispatch begins only after the event, attendees, notifications and audit
    // entry are persisted. Return delivery counts for operational diagnostics.
    const [smsDelivery, emailDelivery] = await Promise.all([
      this.notifySms("created", created, attendeeIds),
      this.notifyEmail("created", created, attendeeIds),
    ]);
    return {
      event: this.toUnifiedEvent(created, attendeeIds),
      smsDelivery,
      emailDelivery,
      whatsappDelivery,
      notificationsCreated: inAppNotifications.filter(Boolean).length,
    };
  }

  async update(id: number, values: Record<string, any>) {
    if (!Number.isFinite(id) || id <= 0) throw new Error("A valid calendar event id is required.");
    const [existing] = await this.repo.find(schema.meetings, id);
    if (!existing) throw new Error("Calendar event not found.");
    if (this.user.role !== "ADMIN" && existing.organizerId !== this.user.id) {
      throw new Error("Only the event organizer or an administrator can edit this event.");
    }

    const title = values.title === undefined ? existing.title : String(values.title).trim();
    const startsAt = values.startsAt ? new Date(values.startsAt) : new Date(existing.startsAt);
    const endsAt = values.endsAt ? new Date(values.endsAt) : new Date(existing.endsAt);
    if (!title) throw new Error("Event title is required.");
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new Error("A valid start and end date are required.");
    }
    if (endsAt <= startsAt) throw new Error("The event end time must be after its start time.");

    const attendeeIds = [...new Set((values.attendeeIds ?? []).map(Number).filter(Boolean))] as number[];
    for (const userId of attendeeIds) {
      const [member] = await this.repo.find(schema.users, userId);
      if (!member) throw new Error("An attendee does not belong to this workspace.");
    }
    const [updated] = await this.repo.update(schema.meetings, id, {
      title, eventType: values.eventType ?? existing.eventType,
      startsAt,
      endsAt,
      clientId: values.clientId === undefined ? existing.clientId : Number(values.clientId) || null,
      projectId: values.projectId === undefined ? existing.projectId : Number(values.projectId) || null,
      location: values.location ?? existing.location, notes: values.notes ?? existing.notes,
      reminderAt: values.reminderAt ? new Date(values.reminderAt) : null, reminderSent: false,
    });
    await this.db.delete(schema.calendarEventAttendees).where(and(eq(schema.calendarEventAttendees.workspaceId, this.user.workspaceId!), eq(schema.calendarEventAttendees.eventId, id)));
    for (const userId of attendeeIds) await this.repo.create(schema.calendarEventAttendees, { eventId: id, userId, responseStatus: "Pending" });
    await this.repo.log(this.user.id, "calendar_event_updated", "meetings", id, values, { clientId: updated.clientId, projectId: updated.projectId });
    let notificationsCreated = 0;
    try {
      const { NotificationService } = await import("@/lib/services/notification-service");
      const inAppNotifications = await new NotificationService(this.db).notifyCalendarRecipients(this.user.workspaceId!, "updated", updated, attendeeIds);
      notificationsCreated = inAppNotifications.filter(Boolean).length;
    } catch (error) {
      console.warn("Calendar update notification dispatch failed after the event was saved.", error);
    }

    let whatsappDelivery: any = { queued: 0, skipped: "Notification delivery unavailable" };
    try {
      const whatsapp = new WhatsAppService(this.db);
      whatsappDelivery = await whatsapp.enqueue({
        workspaceId: this.user.workspaceId!, eventKind: "calendar", eventId: updated.id,
        title: updated.title, eventType: updated.eventType, startsAt: updated.startsAt,
        location: updated.location, description: updated.notes, createdByName: this.user.name,
        link: `${String(values.crmOrigin || "").replace(/\/$/, "")}/#/calendar?event=${updated.id}`,
        recipientUserIds: attendeeIds,
        action: "updated",
      });
      if (whatsappDelivery.queued) void whatsapp.kick();
    } catch (error) {
      console.warn("WhatsApp update dispatch failed after the event was saved.", error);
    }

    const [smsDelivery, emailDelivery] = await Promise.all([
      this.notifySms("updated", updated, attendeeIds),
      this.notifyEmail("updated", updated, attendeeIds),
    ]);

    return {
      event: this.toUnifiedEvent(updated, attendeeIds),
      attendeeIds,
      smsDelivery,
      emailDelivery,
      whatsappDelivery,
      notificationsCreated,
    };
  }

  async remove(id: number) {
    if (!Number.isFinite(id) || id <= 0) throw new Error("A valid calendar event id is required.");
    const [existing] = await this.repo.find(schema.meetings, id);
    if (!existing) throw new Error("Calendar event not found.");
    if (this.user.role !== "ADMIN" && existing.organizerId !== this.user.id) {
      throw new Error("Only the event organizer or an administrator can delete this event.");
    }
    const attendees = await this.repo.list(schema.calendarEventAttendees);
    const attendeeIds = attendees.filter((row: any) => row.eventId === id).map((row: any) => row.userId);
    await this.db.delete(schema.calendarEventAttendees).where(and(eq(schema.calendarEventAttendees.workspaceId, this.user.workspaceId!), eq(schema.calendarEventAttendees.eventId, id)));
    await this.repo.remove(schema.meetings, id);
    await this.repo.log(this.user.id, "calendar_event_deleted", "meetings", id, existing, { clientId: existing.clientId, projectId: existing.projectId });
    try {
      const { NotificationService } = await import("@/lib/services/notification-service");
      await new NotificationService(this.db).notifyCalendarRecipients(this.user.workspaceId!, "cancelled", existing, attendeeIds);
    } catch (error) {
      console.warn("Calendar delete notification dispatch failed after the event was deleted.", error);
    }

    let whatsappDelivery: any = { queued: 0, skipped: "Notification delivery unavailable" };
    try {
      const whatsapp = new WhatsAppService(this.db);
      whatsappDelivery = await whatsapp.enqueue({
        workspaceId: this.user.workspaceId!, eventKind: "calendar", eventId: existing.id,
        title: existing.title, eventType: existing.eventType, startsAt: existing.startsAt,
        location: existing.location, description: existing.notes, createdByName: this.user.name,
        link: `/#/calendar?event=${existing.id}`,
        recipientUserIds: attendeeIds,
        action: "cancelled",
      });
      if (whatsappDelivery.queued) void whatsapp.kick();
    } catch (error) {
      console.warn("WhatsApp cancellation dispatch failed after the event was deleted.", error);
    }

    await Promise.all([
      this.notifySms("cancelled", existing, attendeeIds),
      this.notifyEmail("cancelled", existing, attendeeIds),
    ]);
    return { whatsappDelivery };
  }
}
