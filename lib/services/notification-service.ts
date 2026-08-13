import { and, eq } from "drizzle-orm";
import { notifications, users } from "@/db/schema";

export type NotificationCategory = "calendar" | "client" | "project" | "task" | "message";
export type NotificationPriority = "low" | "medium" | "high";
type CreateInput = { userId: number; title: string; message: string; type: NotificationCategory; priority?: NotificationPriority; eventId?: number | null; deepLink?: string };

type PreferenceColumn = "notifyCalendar" | "notifyClient" | "notifyProject" | "notifyTask";
const preferenceColumn: Partial<Record<NotificationCategory, PreferenceColumn>> = {
  calendar: "notifyCalendar",
  client: "notifyClient",
  project: "notifyProject",
  task: "notifyTask",
};

export class NotificationService {
  constructor(private readonly db: any) {}

  async createNotification(input: CreateInput) {
    const [recipient] = await this.db.select().from(users).where(eq(users.id, input.userId));
    if (!recipient || recipient.disabled) return null;

    // Category-specific preferences apply to calendar/client/project/task.
    // Team Chat has no dedicated preference column, so its in-app notification
    // is created for every active internal recipient. Delivery channels are
    // still controlled independently by notifyBrowser / notifyMobilePush.
    const preference = preferenceColumn[input.type];
    if (preference && !recipient[preference]) return null;

    const [created] = await this.db.insert(notifications).values({
      userId: input.userId,
      title: input.title,
      message: input.message,
      type: input.type,
      priority: input.priority ?? "medium",
      eventId: input.eventId ?? null,
      read: false,
      createdAt: new Date(),
    }).returning();

    if (recipient.notifyMobilePush && recipient.fcmToken) {
      await this.sendPushNotification(recipient.fcmToken, created, input.deepLink).catch(error => {
        console.warn("Unable to send mobile push notification.", error);
      });
    }

    return created;
  }

  async notifyTeamChatRecipients(senderId: number, senderName: string, content: string, attachmentType?: string | null) {
    // Team Chat is agency-wide in this product, so notify every active internal
    // team member except the sender. Client accounts never receive team chat.
    const members = await this.db.select().from(users);
    const recipients = members.filter((member: any) =>
      member.id !== senderId &&
      member.role !== "CLIENT" &&
      !member.disabled,
    );

    const trimmed = content.trim();
    const attachmentDescription = attachmentType === "audio"
      ? "sent a voice message"
      : attachmentType === "image"
        ? "sent an image"
        : attachmentType
          ? "sent a file"
          : "sent a message";
    const body = trimmed
      ? `${senderName}: ${trimmed.length > 160 ? `${trimmed.slice(0, 157)}...` : trimmed}`
      : `${senderName} ${attachmentDescription}.`;

    return Promise.all(recipients.map((recipient: any) => this.createNotification({
      userId: recipient.id,
      title: "New Team Chat message",
      message: body,
      type: "message",
      priority: "medium",
      deepLink: "/#/chat",
    })));
  }

  async notifyPrivateChatRecipient(
    senderId: number,
    recipientId: number,
    senderName: string,
    content: string,
    attachmentType?: string | null,
  ) {
    if (senderId === recipientId) return null;
    const trimmed = content.trim();
    const attachmentDescription = attachmentType === "audio"
      ? "sent a voice message"
      : attachmentType === "image"
        ? "sent an image"
        : attachmentType
          ? "sent a file"
          : "sent a message";
    const body = trimmed
      ? `${senderName}: ${trimmed.length > 160 ? `${trimmed.slice(0, 157)}...` : trimmed}`
      : `${senderName} ${attachmentDescription}.`;

    return this.createNotification({
      userId: recipientId,
      title: `New message from ${senderName}`,
      message: body,
      type: "message",
      priority: "medium",
      deepLink: `/#/chat?dm=${senderId}`,
    });
  }

  async notifyTaskEvent(
    recipientId: number,
    action: "assigned" | "updated" | "completed" | "reassigned",
    task: { id: number; title: string; status?: string | null; progress?: number | null; priority?: string | null },
    actorName: string,
  ) {
    const title = action === "assigned" || action === "reassigned"
      ? "New task assignment"
      : action === "completed"
        ? "Task completed"
        : "Task updated";
    const detail = action === "assigned" || action === "reassigned"
      ? `${actorName} assigned you "${task.title}".`
      : action === "completed"
        ? `${actorName} completed "${task.title}".`
        : `${actorName} updated "${task.title}" to ${task.status ?? "updated"} (${Math.max(0, Math.min(100, Number(task.progress ?? 0)))}%).`;
    return this.createNotification({
      userId: recipientId,
      title,
      message: detail,
      type: "task",
      priority: task.priority === "High" || action === "assigned" || action === "reassigned" ? "high" : "medium",
      eventId: task.id,
      deepLink: `/#/tasks?task=${task.id}`,
    });
  }

  async notifyProjectEvent(
    recipientId: number,
    action: "assigned" | "updated" | "status_changed",
    project: { id: number; title: string; status?: string | null },
    actorName: string,
  ) {
    const title = action === "assigned" ? "Project assigned" : action === "status_changed" ? "Pipeline stage changed" : "Project updated";
    const detail = action === "status_changed"
      ? `${actorName} moved "${project.title}" to ${project.status ?? "a new stage"}.`
      : action === "assigned"
        ? `${actorName} assigned you "${project.title}".`
        : `${actorName} updated "${project.title}".`;
    return this.createNotification({
      userId: recipientId,
      title,
      message: detail,
      type: "project",
      priority: action === "assigned" ? "high" : "medium",
      eventId: project.id,
      deepLink: `/#/projects?project=${project.id}`,
    });
  }

  async notifyCalendarAdministrators(workspaceId: number, action: "created" | "updated" | "cancelled", event: { id: number; title: string }) {
    const members = await this.db.select().from(users);
    const admins = members.filter((user: any) => user.workspaceId === workspaceId && user.role === "ADMIN" && user.notifyCalendar);
    return Promise.all(admins.map((admin: any) => this.createNotification({
      userId: admin.id, title: `Calendar event ${action}`, message: `${event.title} was ${action}.`, type: "calendar",
      priority: action === "cancelled" ? "high" : "medium", eventId: event.id, deepLink: `/#/calendar?event=${event.id}`,
    })));
  }

  async notifyCalendarRecipients(workspaceId: number, action: "created" | "updated" | "cancelled", event: { id: number; title: string }, attendeeIds: number[] = []) {
    const members = await this.db.select().from(users);
    const recipientIds = new Set<number>([
      ...attendeeIds,
      ...members.filter((member: any) => member.workspaceId === workspaceId && member.role === "ADMIN").map((member: any) => member.id),
    ]);
    return Promise.all([...recipientIds].map(userId => this.createNotification({
      userId,
      title: action === "created" ? "New calendar event" : action === "updated" ? "Calendar event updated" : "Calendar event cancelled",
      message: `${event.title} was ${action}.`,
      type: "calendar",
      priority: action === "cancelled" ? "high" : "medium",
      eventId: event.id,
      deepLink: `/#/calendar?event=${event.id}`,
    })));
  }

  async sendBrowserNotification(userId: number, title: string, message: string, eventId?: number) {
    return this.createNotification({ userId, title, message, type: "calendar", priority: "medium", eventId, deepLink: eventId ? `/#/calendar?event=${eventId}` : "/#/calendar" });
  }

  private base64Url(input: string | ArrayBuffer) {
    const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  private async getFirebaseAccessToken(clientEmail: string, privateKey: string) {
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${this.base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${this.base64Url(JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }))}`;
    const normalizedKey = privateKey
      .replace(/\\n/g, "\n")
      .replace("-----BEGIN PRIVATE KEY-----", "")
      .replace("-----END PRIVATE KEY-----", "")
      .replace(/\s+/g, "");
    const binaryKey = Uint8Array.from(atob(normalizedKey), char => char.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey("pkcs8", binaryKey, {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    }, false, ["sign"]);
    const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(unsigned));
    const assertion = `${unsigned}.${this.base64Url(signature)}`;
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });
    const result = await response.json() as { access_token?: string; error?: string; error_description?: string };
    if (!response.ok || !result.access_token) {
      throw new Error(`Firebase OAuth failed (${response.status}): ${result.error_description || result.error || "Unknown error"}`);
    }
    return result.access_token;
  }

  async sendPushNotification(token: string, notification: { title: string; message: string; eventId?: number | null }, deepLink = "/#/calendar") {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    if (!projectId || !clientEmail || !privateKey) return { skipped: true, reason: "Firebase is not configured" };

    const accessToken = await this.getFirebaseAccessToken(clientEmail, privateKey);
    const origin = "https://amana-digital-crm.amana-digital-crm.workers.dev";
    const absoluteLink = deepLink.startsWith("https://") ? deepLink : `${origin}${deepLink}`;
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: notification.title, body: notification.message },
          data: { url: deepLink, eventId: String(notification.eventId ?? "") },
          webpush: { headers: { Urgency: "high", TTL: "60" }, fcm_options: { link: absoluteLink } },
        },
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(`FCM send failed (${response.status}): ${JSON.stringify(result)}`);
    return result;
  }

  async markAsRead(id: number, userId: number) { return (await this.db.update(notifications).set({ read: true }).where(and(eq(notifications.id, id), eq(notifications.userId, userId))).returning())[0] ?? null; }
  async markAllAsRead(userId: number) { return this.db.update(notifications).set({ read: true }).where(eq(notifications.userId, userId)); }
  async markTypeAsRead(userId: number, type: NotificationCategory) { return this.db.update(notifications).set({ read: true }).where(and(eq(notifications.userId, userId), eq(notifications.type, type))); }
  async deleteNotification(id: number, userId: number) { return this.db.delete(notifications).where(and(eq(notifications.id, id), eq(notifications.userId, userId))); }
  async getUnreadCount(userId: number) { const rows = await this.db.select().from(notifications).where(eq(notifications.userId, userId)); return rows.filter((row: any) => !row.read).length; }
}
