import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { notifications, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";
import { NotificationService } from "@/lib/services/notification-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const db = getDb() as any; await ensureSeeded(db);
  const user = await authenticate(request); if (!user) return unauthorized();
  const url = new URL(request.url);
  const rows = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(Math.min(100, Number(url.searchParams.get("limit")) || 30));
  const [profile] = await db.select().from(users).where(eq(users.id, user.id));
  return Response.json({ notifications: rows, unreadCount: rows.filter((row: any) => !row.read).length, preferences: { notifyCalendar: profile.notifyCalendar, notifyClient: profile.notifyClient, notifyTask: profile.notifyTask, notifyProject: profile.notifyProject, notifyBrowser: profile.notifyBrowser, notifyMobilePush: profile.notifyMobilePush, notifyWhatsApp: profile.notifyWhatsApp } }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const db = getDb() as any; await ensureSeeded(db);
  const user = await authenticate(request); if (!user) return unauthorized();
  const body = await request.json() as Record<string, unknown>;
  const allowed = ["fcmToken", "notifyCalendar", "notifyClient", "notifyTask", "notifyProject", "notifyBrowser", "notifyMobilePush", "notifyWhatsApp"] as const;
  const values = Object.fromEntries(allowed.filter(key => key in body).map(key => [key, key === "fcmToken" ? String(body[key] ?? "") || null : Boolean(body[key]) ]));
  const [updated] = await db.update(users).set(values).where(eq(users.id, user.id)).returning();
  return Response.json({ fcmTokenSaved: Boolean(updated.fcmToken), preferences: Object.fromEntries(allowed.slice(1).map(key => [key, updated[key]])) });
}

export async function PATCH(request: Request) {
  const db = getDb() as any; const user = await authenticate(request); if (!user) return unauthorized();
  const body = await request.json() as { id?: number; all?: boolean; type?: "calendar" | "client" | "project" | "task" | "message" };
  const service = new NotificationService(db);
  if (body.all) { await service.markAllAsRead(user.id); return Response.json({ ok: true }); }
  if (body.type) { await service.markTypeAsRead(user.id, body.type); return Response.json({ ok: true }); }
  if (!body.id) return Response.json({ error: "Notification ID is required." }, { status: 400 });
  const updated = await service.markAsRead(Number(body.id), user.id);
  return updated ? Response.json(updated) : Response.json({ error: "Notification not found." }, { status: 404 });
}

export async function DELETE(request: Request) {
  const db = getDb() as any; const user = await authenticate(request); if (!user) return unauthorized();
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return Response.json({ error: "Notification ID is required." }, { status: 400 });
  await new NotificationService(db).deleteNotification(id, user.id);
  return new Response(null, { status: 204 });
}
