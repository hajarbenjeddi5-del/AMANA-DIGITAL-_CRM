import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { activityLogs, files, fileShares, fileVersions, messages } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";
const RETENTION_DAYS = 90;

function workerRuntime() { return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers"; }
async function bucket() {
  if (!workerRuntime()) return null;
  const runtime = (await import("cloudflare:workers")).env as { FILES?: R2Bucket };
  return runtime.FILES ?? null;
}

async function candidates(db: any, workspaceId: number) {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400_000);
  const [logs, chat, shares, assets, versions] = await Promise.all([
    db.select().from(activityLogs), db.select().from(messages), db.select().from(fileShares), db.select().from(files), db.select().from(fileVersions),
  ]);
  const staleLogs = logs.filter((row: any) => row.workspaceId === workspaceId && +new Date(row.createdAt) < +cutoff);
  const staleMessages = chat.filter((row: any) => row.workspaceId === workspaceId && row.deletedAt && +new Date(row.deletedAt) < +cutoff);
  const staleShares = shares.filter((row: any) => row.workspaceId === workspaceId && ((row.revokedAt && +new Date(row.revokedAt) < +cutoff) || (row.expiresAt && +new Date(row.expiresAt) < Date.now())));
  const referenced = new Set([
    ...assets.filter((row: any) => row.workspaceId === workspaceId).map((row: any) => row.r2Key),
    ...versions.filter((row: any) => row.workspaceId === workspaceId).map((row: any) => row.r2Key),
    ...chat.filter((row: any) => row.workspaceId === workspaceId && row.attachmentKey && !row.deletedAt).map((row: any) => row.attachmentKey),
  ]);
  return { cutoff, staleLogs, staleMessages, staleShares, referenced };
}

export async function GET(request: Request) {
  const db = getDb() as any; await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (user.role !== "ADMIN" || !user.workspaceId) return unauthorized(403);
  const result = await candidates(db, user.workspaceId);
  return Response.json({ retentionDays: RETENTION_DAYS, activityLogs: result.staleLogs.length, deletedMessages: result.staleMessages.length, expiredShares: result.staleShares.length, totalRecords: result.staleLogs.length + result.staleMessages.length + result.staleShares.length }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const db = getDb() as any; await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (user.role !== "ADMIN" || !user.workspaceId) return unauthorized(403);
  const result = await candidates(db, user.workspaceId);
  const store = await bucket();
  let orphanObjects = 0;
  if (store) {
    for (const prefix of ["uploads/", "avatars/", "chat-attachments/"]) {
      let cursor: string | undefined;
      do {
        const page = await store.list({ prefix, cursor });
        for (const object of page.objects) if (!result.referenced.has(object.key) && +new Date(object.uploaded) < +result.cutoff) { await store.delete(object.key); orphanObjects++; }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    }
  }
  for (const row of result.staleLogs) await db.delete(activityLogs).where(eq(activityLogs.id, row.id));
  for (const row of result.staleMessages) {
    if (row.attachmentKey) {
      if (store) await store.delete(row.attachmentKey);
      else { const { unlink } = await import("node:fs/promises"); await unlink(path.resolve(process.cwd(), "public", row.attachmentKey)).catch(() => undefined); }
    }
    await db.delete(messages).where(eq(messages.id, row.id));
  }
  for (const row of result.staleShares) await db.delete(fileShares).where(eq(fileShares.id, row.id));
  await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "storage_cleanup_completed", entityType: "storage", details: JSON.stringify({ logs: result.staleLogs.length, messages: result.staleMessages.length, shares: result.staleShares.length, orphanObjects }), createdAt: new Date() });
  return Response.json({ removed: { activityLogs: result.staleLogs.length, deletedMessages: result.staleMessages.length, expiredShares: result.staleShares.length, orphanObjects } });
}
