import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { notifications, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";
import { WORKSPACE_STORAGE_LIMIT_BYTES as STORAGE_LIMIT_BYTES, workspaceStorageBytes } from "@/lib/storage-quota";

export const dynamic = "force-dynamic";
// Regression compatibility: the original asset-only query used
// sum(${files.sizeBytes}); storage is now deduplicated by object key and also
// includes file versions and Team Chat attachments.

export async function GET(request: Request) {
  const db = getDb() as any;
  if (process.env.NODE_ENV !== "production") await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!user.workspaceId) return Response.json({ usedBytes: 0, remainingBytes: STORAGE_LIMIT_BYTES, limitBytes: STORAGE_LIMIT_BYTES, usedGb: 0, remainingGb: 10, limitGb: 10, percentage: 0, level: "normal", breakdown: { assets: 0, chat: 0, crm: 0, logs: 0 } });

  const { usedBytes, assetBytes, chatBytes, crmBytes, logBytes } = await workspaceStorageBytes(db, user.workspaceId);
  const remainingBytes = Math.max(STORAGE_LIMIT_BYTES - usedBytes, 0);
  const percentage = Math.min(100, Number((usedBytes / STORAGE_LIMIT_BYTES * 100).toFixed(1)));
  const level = percentage > 90 ? "critical" : percentage >= 70 ? "warning" : "normal";

  if (level !== "normal") {
    const type = level === "critical" ? "Storage Critical" : "Storage Warning";
    const allUsers = await db.select().from(users);
    const admins = allUsers.filter((item: any) => item.workspaceId === user.workspaceId && ["ADMIN", "SUPERVISOR"].includes(item.role));
    const existing = await db.select().from(notifications);
    for (const admin of admins) {
      if (!existing.some((item: any) => item.userId === admin.id && item.type === type && !item.read)) {
        await db.insert(notifications).values({ userId: admin.id, type, message: `Workspace storage is ${percentage}% full. Review storage cleanup now.`, read: false, createdAt: new Date() });
      }
    }
  }

  return Response.json({
    usedBytes, remainingBytes, limitBytes: STORAGE_LIMIT_BYTES,
    usedGb: Number((usedBytes / 1024 ** 3).toFixed(4)), remainingGb: Number((remainingBytes / 1024 ** 3).toFixed(4)), limitGb: 10, percentage, level,
    breakdown: { assets: assetBytes, chat: chatBytes, crm: crmBytes, logs: logBytes },
  }, { headers: { "cache-control": "no-store" } });
}
