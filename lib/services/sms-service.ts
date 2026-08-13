import * as schema from "@/db/schema";

export type CalendarSmsAction = "created" | "updated" | "cancelled";

type CalendarSmsEvent = {
  id: number;
  title: string;
  startsAt: Date | string | number;
  organizerId?: number | null;
  clientId?: number | null;
  projectId?: number | null;
};

type SmsRecipient = { phone: string | null; name: string };
type SmsResult = { phone: string; status: "sent" | "failed"; sid?: string; error?: string };
type TwilioConfig = { accountSid: string; authToken: string; from: string };

/**
 * Twilio SMS integration for the Cloudflare Worker runtime used in production.
 *
 * The official `twilio` package is installed for Node-based scripts and future
 * tooling, while runtime delivery uses Twilio's supported REST API directly.
 * This avoids bundling Node-only SDK internals into the Worker.
 */
export class SmsService {
  constructor(private readonly db: any) {}

  /** Read local `.env` values in Node and bound environment values in Workers. */
  private async config(): Promise<TwilioConfig | null> {
    const local: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {};
    let runtime: Record<string, unknown> = {};
    if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
      runtime = (await import("cloudflare:workers")).env as Record<string, unknown>;
    }
    const value = (key: string) => String(runtime[key] ?? local[key] ?? "").trim();
    const accountSid = value("TWILIO_ACCOUNT_SID");
    const authToken = value("TWILIO_AUTH_TOKEN");
    const from = value("TWILIO_PHONE_NUMBER");
    return accountSid && authToken && from ? { accountSid, authToken, from } : null;
  }

  async isConfigured() {
    return Boolean(await this.config());
  }

  /** Normalize Moroccan local numbers and reject ambiguous/invalid values. */
  normalizePhone(phone: string | null | undefined) {
    if (!phone) return null;
    const compact = phone.trim().replace(/[\s().-]/g, "");
    const international = compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
    const normalized = international.startsWith("0")
      ? `+212${international.slice(1)}`
      : international.startsWith("212")
        ? `+${international}`
        : international;
    return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : null;
  }

  async sendSms(to: string, body: string) {
    const config = await this.config();
    if (!config) {
      return { skipped: true as const, reason: "Twilio is not configured" };
    }
    const normalizedTo = this.normalizePhone(to);
    const normalizedFrom = this.normalizePhone(config.from);
    if (!normalizedTo) throw new Error("The SMS recipient phone number is not valid E.164 format.");
    if (!normalizedFrom) throw new Error("TWILIO_PHONE_NUMBER must use international E.164 format.");

    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`, {
      method: "POST",
      headers: {
        authorization: `Basic ${btoa(`${config.accountSid}:${config.authToken}`)}`,
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: new URLSearchParams({ To: normalizedTo, From: normalizedFrom, Body: body }),
    });
    const payload = await response.json().catch(() => ({})) as { sid?: string; message?: string; code?: number };
    if (!response.ok) throw new Error(payload.message || `Twilio rejected the SMS (${response.status}).`);
    return { skipped: false as const, sid: payload.sid ?? "" };
  }

  async notifyCalendarEvent(
    workspaceId: number,
    action: CalendarSmsAction,
    event: CalendarSmsEvent,
    attendeeIds: number[] = [],
  ) {
    if (!(await this.isConfigured())) return { skipped: true, reason: "Twilio is not configured", sent: 0, failed: 0, invalid: 0, results: [] as SmsResult[] };

    const [users, clients, projects] = await Promise.all([
      this.db.select().from(schema.users),
      this.db.select().from(schema.clients),
      this.db.select().from(schema.projects),
    ]);
    const client = clients.find((row: any) => row.workspaceId === workspaceId && row.id === event.clientId);
    const project = projects.find((row: any) => row.workspaceId === workspaceId && row.id === event.projectId);
    const recipientUserIds = new Set<number>([
      ...attendeeIds,
      ...(event.organizerId ? [event.organizerId] : []),
      ...users.filter((row: any) => row.workspaceId === workspaceId && ["ADMIN", "PROJECT_MANAGER"].includes(String(row.role).toUpperCase().replaceAll(" ", "_"))).map((row: any) => row.id),
      ...(project?.assignedTo ? [project.assignedTo] : []),
    ]);
    const recipients: SmsRecipient[] = [
      ...users.filter((row: any) => row.workspaceId === workspaceId && recipientUserIds.has(row.id))
        .map((row: any) => ({ phone: row.phone, name: row.name })),
      ...(client?.phone ? [{ phone: client.phone, name: client.name || client.company }] : []),
    ];

    const uniqueRecipients = new Map<string, SmsRecipient>();
    let invalid = 0;
    for (const recipient of recipients) {
      const phone = this.normalizePhone(recipient.phone);
      if (phone) uniqueRecipients.set(phone, { ...recipient, phone });
      else if (recipient.phone?.trim()) invalid += 1;
    }
    const body = this.calendarMessage(action, event, client?.name || client?.company);
    const results: SmsResult[] = await Promise.all([...uniqueRecipients.keys()].map(async phone => {
      try {
        const result = await this.sendSms(phone, body);
        return result.skipped
          ? { phone, status: "failed" as const, error: result.reason }
          : { phone, status: "sent" as const, sid: result.sid };
      } catch (error) {
        return { phone, status: "failed" as const, error: error instanceof Error ? error.message : "SMS delivery failed" };
      }
    }));
    const sent = results.filter(result => result.status === "sent").length;
    return { skipped: false, sent, failed: results.length - sent, invalid, results };
  }

  private calendarMessage(action: CalendarSmsAction, event: CalendarSmsEvent, clientName?: string) {
    const startsAt = new Date(event.startsAt);
    const date = new Intl.DateTimeFormat("fr-MA", {
      timeZone: "Africa/Casablanca", dateStyle: "medium",
    }).format(startsAt);
    const time = new Intl.DateTimeFormat("fr-MA", {
      timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit",
    }).format(startsAt);
    const withClient = clientName ? ` avec ${clientName}` : "";
    if (action === "created") return `📅 Nouvel événement : ${event.title}${withClient}, le ${date} à ${time}.`;
    if (action === "updated") return `✏️ Événement modifié : ${event.title}, reprogrammé le ${date} à ${time}.`;
    return `❌ Événement annulé : ${event.title}.`;
  }
}
