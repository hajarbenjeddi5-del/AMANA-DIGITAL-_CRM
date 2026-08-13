import { and, desc, eq, inArray, lte } from "drizzle-orm";
import * as schema from "@/db/schema";

const MAX_ATTEMPTS = 5;

export type WhatsAppEvent = {
  workspaceId: number;
  eventKind: "calendar" | "task" | "project" | "reminder";
  eventId: number;
  title: string;
  eventType: string;
  startsAt: Date | string | number;
  location?: string | null;
  description?: string | null;
  createdByName: string;
  link: string;
  recipientUserIds?: number[];
  action?: "created" | "updated" | "cancelled" | "assigned";
};

type MetaConfig = {
  accessToken: string;
  phoneNumberId: string;
  graphVersion: string;
  templateName?: string;
  templateLanguage: string;
};

type QueuePayload = WhatsAppEvent & { recipientName: string };

/** Database-backed Meta WhatsApp Cloud API outbox.
 * Event handlers only enqueue rows. Delivery runs after the response and is
 * also retried by the CRM automation endpoint, so event creation stays fast. */
export class WhatsAppService {
  constructor(private readonly db: any) {}

  private async config(): Promise<MetaConfig | null> {
    const local: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {};
    let runtime: Record<string, unknown> = {};
    if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
      runtime = (await import("cloudflare:workers")).env as Record<string, unknown>;
    }
    const value = (key: string) => String(runtime[key] ?? local[key] ?? "").trim();
    const accessToken = value("WHATSAPP_ACCESS_TOKEN");
    const phoneNumberId = value("WHATSAPP_PHONE_NUMBER_ID");
    const graphVersion = value("WHATSAPP_GRAPH_VERSION");
    if (!accessToken || !phoneNumberId || !graphVersion) return null;
    return {
      accessToken,
      phoneNumberId,
      graphVersion,
      templateName: value("WHATSAPP_TEMPLATE_NAME") || undefined,
      templateLanguage: value("WHATSAPP_TEMPLATE_LANGUAGE") || "en_US",
    };
  }

  normalizePhone(phone: string | null | undefined) {
    if (!phone) return null;
    const compact = phone.trim().replace(/[\s().-]/g, "");
    const international = compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
    const normalized = international.startsWith("0")
      ? `+212${international.slice(1)}`
      : international.startsWith("212") ? `+${international}` : international;
    return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized.slice(1) : null;
  }

  async getSettings(workspaceId: number) {
    const [settings] = await this.db.select().from(schema.whatsappSettings).where(eq(schema.whatsappSettings.workspaceId, workspaceId));
    const config = await this.config();
    const enabled = settings?.enabled ?? false;
    return {
      enabled,
      configured: Boolean(config),
      pendingConfiguration: enabled && !config,
      provider: "Meta WhatsApp Cloud API",
      missingConfiguration: config ? [] : ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_GRAPH_VERSION"],
    };
  }

  async setEnabled(workspaceId: number, enabled: boolean, updatedBy: number) {
    const now = new Date();
    const [settings] = await this.db.insert(schema.whatsappSettings)
      .values({ workspaceId, enabled, updatedBy, updatedAt: now })
      .onConflictDoUpdate({ target: schema.whatsappSettings.workspaceId, set: { enabled, updatedBy, updatedAt: now } })
      .returning();
    const configured = Boolean(await this.config());
    return { enabled: settings.enabled, configured, pendingConfiguration: settings.enabled && !configured };
  }

  async getDiagnostics(workspaceId: number) {
    const jobs = await this.db.select().from(schema.whatsappJobs)
      .where(eq(schema.whatsappJobs.workspaceId, workspaceId))
      .orderBy(desc(schema.whatsappJobs.createdAt))
      .limit(10);
    return jobs.map((job: any) => ({
      id: job.id,
      eventKind: job.eventKind,
      eventId: job.eventId,
      recipientUserId: job.recipientUserId,
      recipientPhone: this.maskPhone(job.recipientPhone),
      status: job.status,
      attempts: job.attempts,
      providerMessageId: job.providerMessageId,
      lastError: job.lastError,
      createdAt: job.createdAt,
      sentAt: job.sentAt,
    }));
  }

  /** Exercises formatting, persistence, diagnostics, and the admin UI without
   * contacting Meta. Mock deliveries are explicitly labelled and can never be
   * mistaken for provider acknowledgements. */
  async sendMockTest(workspaceId: number, userId: number, createdByName: string) {
    const [recipient] = await this.db.select().from(schema.users).where(and(eq(schema.users.id, userId), eq(schema.users.workspaceId, workspaceId)));
    if (!recipient || recipient.disabled) throw new Error("The active administrator could not be used as the test recipient.");
    const now = new Date();
    const eventId = Date.now();
    const payload: QueuePayload = {
      workspaceId,
      eventKind: "reminder",
      eventId,
      title: "WhatsApp notification test",
      eventType: "Test notification",
      startsAt: now,
      description: "This is a safe CRM mock delivery. No message was sent to Meta or WhatsApp.",
      createdByName,
      link: "mock://amana-digital-crm/notifications/test",
      recipientUserIds: [userId],
      recipientName: recipient.name,
    };
    const providerMessageId = `mock-${crypto.randomUUID()}`;
    const [job] = await this.db.insert(schema.whatsappJobs).values({
      workspaceId,
      recipientUserId: userId,
      eventKind: payload.eventKind,
      eventId,
      idempotencyKey: `${workspaceId}:mock:${eventId}:${userId}`,
      recipientPhone: this.normalizePhone(recipient.phone) ?? "mock-recipient",
      payload: JSON.stringify(payload),
      status: "sent",
      attempts: 1,
      nextAttemptAt: now,
      providerMessageId,
      lastError: null,
      createdAt: now,
      sentAt: now,
    }).returning();
    const preview = this.message(payload);
    console.info("[whatsapp] mock delivery sent", { jobId: job.id, workspaceId, recipientUserId: userId, providerMessageId });
    return { ok: true, mock: true, providerMessageId, preview, delivery: { ...job, recipientPhone: this.maskPhone(job.recipientPhone) } };
  }

  async enqueue(event: WhatsAppEvent) {
    const [settings, members] = await Promise.all([
      this.getSettings(event.workspaceId),
      this.db.select().from(schema.users).where(eq(schema.users.workspaceId, event.workspaceId)),
    ]);
    if (!settings.configured) return { queued: 0, skipped: "Meta WhatsApp Cloud API is not configured", missingConfiguration: settings.missingConfiguration };
    if (!settings.enabled) return { queued: 0, skipped: "WhatsApp notifications are disabled" };

    let queued = 0;
    let invalid = 0;
    // An explicitly empty assignment list means "send to nobody"; it must not
    // fall back to broadcasting across the workspace.
    const recipients = event.recipientUserIds ? new Set(event.recipientUserIds) : null;
    for (const member of members) {
      if (recipients && !recipients.has(member.id)) continue;
      if (member.disabled || member.role === "CLIENT" || !member.notifyWhatsApp) continue;
      const phone = this.normalizePhone(member.phone);
      const action = event.action || "created";
      const idempotencyKey = `${event.workspaceId}:${event.eventKind}:${event.eventId}:${action}:${member.id}`;
      const payload: QueuePayload = { ...event, recipientName: member.name };
      const [job] = await this.db.insert(schema.whatsappJobs).values({
        workspaceId: event.workspaceId,
        recipientUserId: member.id,
        eventKind: event.eventKind,
        eventId: event.eventId,
        idempotencyKey,
        recipientPhone: phone,
        payload: JSON.stringify(payload),
        status: phone ? "pending" : "skipped",
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: phone ? null : "No valid WhatsApp number",
        createdAt: new Date(),
      }).onConflictDoNothing({ target: schema.whatsappJobs.idempotencyKey }).returning();
      if (job && phone) queued++;
      if (job && !phone) invalid++;
    }
    const skipped = recipients && !queued && !invalid ? "No active assigned user has WhatsApp notifications enabled" : undefined;
    console.info("[whatsapp] enqueue", { workspaceId: event.workspaceId, eventKind: event.eventKind, eventId: event.eventId, assignedRecipients: recipients?.size ?? members.length, queued, invalid, skipped });
    return { queued, invalid, skipped };
  }

  /** Attach delivery to the Worker lifecycle without awaiting it in the event handler. */
  async kick() {
    const work = this.processQueue().catch(error => {
      console.error("[whatsapp] queue execution failed", { error: error instanceof Error ? error.message : String(error) });
      throw error;
    });
    try {
      const { waitUntil } = await import("cloudflare:workers");
      waitUntil(work);
      return { scheduled: true };
    } catch {
      return work;
    }
  }

  async processQueue(limit = 20) {
    const now = new Date();
    const jobs = await this.db.select().from(schema.whatsappJobs)
      .where(and(inArray(schema.whatsappJobs.status, ["pending", "retry"]), lte(schema.whatsappJobs.nextAttemptAt, now)))
      .limit(limit);
    let sent = 0;
    let retried = 0;
    const failures: { jobId: number; error: string; willRetry: boolean }[] = [];
    for (const job of jobs) {
      const [claimed] = await this.db.update(schema.whatsappJobs)
        .set({ status: "processing" })
        .where(and(eq(schema.whatsappJobs.id, job.id), inArray(schema.whatsappJobs.status, ["pending", "retry"])))
        .returning();
      if (!claimed) continue;
      try {
        const providerMessageId = await this.send(job.recipientPhone!, JSON.parse(job.payload) as QueuePayload);
        await this.db.update(schema.whatsappJobs).set({ status: "sent", attempts: job.attempts + 1, providerMessageId, sentAt: new Date(), lastError: null }).where(eq(schema.whatsappJobs.id, job.id));
        console.info("[whatsapp] delivery sent", { jobId: job.id, eventKind: job.eventKind, eventId: job.eventId, recipientUserId: job.recipientUserId, recipientPhone: this.maskPhone(job.recipientPhone), providerMessageId });
        sent++;
      } catch (error) {
        const attempts = job.attempts + 1;
        const retry = attempts < MAX_ATTEMPTS;
        const delayMinutes = Math.min(60, 2 ** attempts);
        const message = error instanceof Error ? error.message : "WhatsApp delivery failed";
        await this.db.update(schema.whatsappJobs).set({
          status: retry ? "retry" : "failed",
          attempts,
          nextAttemptAt: new Date(Date.now() + delayMinutes * 60_000),
          lastError: message.slice(0, 500),
        }).where(eq(schema.whatsappJobs.id, job.id));
        failures.push({ jobId: job.id, error: message, willRetry: retry });
        console.error("[whatsapp] delivery failed", { jobId: job.id, eventKind: job.eventKind, eventId: job.eventId, recipientUserId: job.recipientUserId, recipientPhone: this.maskPhone(job.recipientPhone), attempts, willRetry: retry, error: message });
        if (retry) retried++;
      }
    }
    return { processed: jobs.length, sent, retried, failures };
  }

  private maskPhone(phone: string | null | undefined) {
    return phone ? `${phone.slice(0, 3)}***${phone.slice(-4)}` : null;
  }

  private message(payload: QueuePayload) {
    const startsAt = new Date(payload.startsAt);
    const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", day: "2-digit", month: "short", year: "numeric" }).format(startsAt);
    const time = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Casablanca", hour: "numeric", minute: "2-digit" }).format(startsAt);
    return [
      payload.action === "updated" ? "✏️ Event Updated"
        : payload.action === "cancelled" ? "❌ Event Cancelled"
          : payload.action === "assigned" ? "✅ New Assignment"
            : "📅 New Event",
      `Title: ${payload.title}`,
      `Type: ${payload.eventType}`,
      `Date: ${date}`,
      `Time: ${time}`,
      payload.location ? `Location: ${payload.location}` : null,
      payload.description ? `Description: ${payload.description}` : null,
      `Created by: ${payload.createdByName}`,
      "",
      "Open in CRM:",
      payload.link,
    ].filter(value => value !== null).join("\n");
  }

  private async send(to: string, payload: QueuePayload) {
    const config = await this.config();
    if (!config) throw new Error("Meta WhatsApp Cloud API is not configured");
    const text = this.message(payload);
    const message = config.templateName ? {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: config.templateName,
        language: { code: config.templateLanguage },
        components: [{ type: "body", parameters: [{ type: "text", text }] }],
      },
    } : { messaging_product: "whatsapp", to, type: "text", text: { preview_url: true, body: text } };
    const endpoint = `https://graph.facebook.com/${encodeURIComponent(config.graphVersion)}/${encodeURIComponent(config.phoneNumberId)}/messages`;
    console.info("[whatsapp] provider request", { endpoint, method: "POST", body: message });
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${config.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    const result = await response.json().catch(() => ({})) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
    console.info("[whatsapp] provider response", { endpoint, status: response.status, ok: response.ok, body: result });
    if (!response.ok || !result.messages?.[0]?.id) {
      const providerError = result.error?.message || `Meta WhatsApp rejected the message (${response.status})`;
      throw new Error(`Meta WhatsApp error ${result.error?.code ?? response.status}: ${providerError}`);
    }
    return result.messages[0].id;
  }
}
