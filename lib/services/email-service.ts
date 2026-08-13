import * as schema from "@/db/schema";

export type CalendarEmailAction = "created" | "updated" | "cancelled";

type CalendarEmailEvent = {
  id: number;
  title: string;
  startsAt: Date | string | number;
  endsAt?: Date | string | number;
  organizerId?: number | null;
  clientId?: number | null;
  projectId?: number | null;
  location?: string | null;
  notes?: string | null;
};

type EmailConfig = { apiKey: string; from: string };
type EmailRecipient = { email: string | null; name: string };
type EmailResult = { email: string; status: "sent" | "failed"; id?: string; error?: string };

const escapeHtml = (value: unknown) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

/** Worker-compatible Resend delivery. Only URLs and delivery metadata are persisted. */
export class EmailService {
  constructor(private readonly db: any) {}

  /** Read `.env` locally and Sites/Cloudflare bindings in production. */
  private async config(): Promise<EmailConfig | null> {
    const local: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {};
    let runtime: Record<string, unknown> = {};
    if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
      runtime = (await import("cloudflare:workers")).env as Record<string, unknown>;
    }
    const value = (key: string) => String(runtime[key] ?? local[key] ?? "").trim();
    const apiKey = value("RESEND_API_KEY");
    const from = value("RESEND_FROM_EMAIL") || "Amana Digital CRM <onboarding@resend.dev>";
    return apiKey ? { apiKey, from } : null;
  }

  async isConfigured() {
    return Boolean(await this.config());
  }

  normalizeEmail(email: string | null | undefined) {
    const normalized = String(email ?? "").trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null;
  }

  async sendEmail(input: { to: string; subject: string; html: string; text: string; idempotencyKey?: string }) {
    const config = await this.config();
    if (!config) return { skipped: true as const, reason: "Resend is not configured" };
    const to = this.normalizeEmail(input.to);
    if (!to) throw new Error("The email recipient address is invalid.");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.apiKey}`,
        "content-type": "application/json",
        "user-agent": "Amana-Digital-CRM/1.0",
        ...(input.idempotencyKey ? { "idempotency-key": input.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({ from: config.from, to: [to], subject: input.subject, html: input.html, text: input.text }),
    });
    const payload = await response.json().catch(() => ({})) as { id?: string; message?: string; name?: string };
    if (!response.ok) throw new Error(payload.message || payload.name || `Resend rejected the email (${response.status}).`);
    return { skipped: false as const, id: payload.id ?? "" };
  }

  async notifyCalendarEvent(workspaceId: number, action: CalendarEmailAction, event: CalendarEmailEvent, attendeeIds: number[] = []) {
    if (!(await this.isConfigured())) {
      return { skipped: true, reason: "Resend is not configured", sent: 0, failed: 0, invalid: 0, results: [] as EmailResult[] };
    }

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
    const recipients: EmailRecipient[] = [
      ...users.filter((row: any) => row.workspaceId === workspaceId && recipientUserIds.has(row.id)).map((row: any) => ({ email: row.email, name: row.name })),
      ...(client?.email ? [{ email: client.email, name: client.name || client.company }] : []),
    ];
    const unique = new Map<string, EmailRecipient>();
    let invalid = 0;
    for (const recipient of recipients) {
      const email = this.normalizeEmail(recipient.email);
      if (email) unique.set(email, { ...recipient, email });
      else if (recipient.email?.trim()) invalid += 1;
    }

    const message = this.calendarMessage(action, event, client?.name || client?.company);
    const results: EmailResult[] = await Promise.all([...unique.entries()].map(async ([email, recipient]) => {
      try {
        const delivery = await this.sendEmail({
          to: email,
          subject: message.subject,
          text: message.text,
          html: this.calendarHtml(recipient.name, message.subject, message.text, event),
          idempotencyKey: `calendar-${action}-${event.id}-${email}`,
        });
        return delivery.skipped
          ? { email, status: "failed" as const, error: delivery.reason }
          : { email, status: "sent" as const, id: delivery.id };
      } catch (error) {
        return { email, status: "failed" as const, error: error instanceof Error ? error.message : "Email delivery failed" };
      }
    }));
    const sent = results.filter(result => result.status === "sent").length;
    return { skipped: false, sent, failed: results.length - sent, invalid, results };
  }

  private calendarMessage(action: CalendarEmailAction, event: CalendarEmailEvent, clientName?: string) {
    const startsAt = new Date(event.startsAt);
    const when = new Intl.DateTimeFormat("fr-MA", {
      timeZone: "Africa/Casablanca", dateStyle: "full", timeStyle: "short",
    }).format(startsAt);
    const withClient = clientName ? ` avec ${clientName}` : "";
    if (action === "created") return { subject: `Nouvel événement : ${event.title}`, text: `L'événement « ${event.title} »${withClient} est programmé le ${when}.` };
    if (action === "updated") return { subject: `Événement modifié : ${event.title}`, text: `L'événement « ${event.title} »${withClient} a été reprogrammé au ${when}.` };
    return { subject: `Événement annulé : ${event.title}`, text: `L'événement « ${event.title} »${withClient} a été annulé.` };
  }

  private calendarHtml(name: string, subject: string, text: string, event: CalendarEmailEvent) {
    const location = event.location ? `<p style="margin:8px 0 0;color:#64748b">Lieu : ${escapeHtml(event.location)}</p>` : "";
    return `<!doctype html><html><body style="margin:0;background:#f6f8fc;font-family:Arial,sans-serif;color:#0f254d"><div style="max-width:620px;margin:0 auto;padding:32px 18px"><div style="background:#0b3b91;padding:22px 26px;border-radius:16px 16px 0 0;color:#fff"><strong style="font-size:18px">Amana Digital CRM</strong><div style="font-size:12px;opacity:.8;margin-top:4px">Visibility. Trust. Growth.</div></div><div style="background:#fff;padding:28px 26px;border:1px solid #e3e9f2;border-top:0;border-radius:0 0 16px 16px"><p style="margin:0 0 14px">Bonjour ${escapeHtml(name)},</p><h1 style="margin:0 0 12px;font-size:22px;color:#0b3b91">${escapeHtml(subject)}</h1><p style="margin:0;color:#334155;line-height:1.65">${escapeHtml(text)}</p>${location}<p style="margin:26px 0 0;color:#64748b;font-size:12px">Cette notification a été envoyée automatiquement depuis votre espace Amana Digital.</p></div></div></body></html>`;
  }
}
