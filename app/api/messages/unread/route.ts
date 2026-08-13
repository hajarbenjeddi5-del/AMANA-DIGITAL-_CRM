import { and, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { chatReadStates, messages } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";

const headers = {
  "cache-control": "private, no-store, no-cache, max-age=0, must-revalidate",
  "vary": "Cookie",
};

function visibleIncomingFilter(user: { id: number; workspaceId?: number | null }, afterId = 0) {
  return and(
    eq(messages.workspaceId, Number(user.workspaceId)),
    ne(messages.senderId, user.id),
    isNull(messages.deletedAt),
    gt(messages.id, afterId),
    or(
      eq(messages.messageKind, "group"),
      and(eq(messages.messageKind, "private"), eq(messages.recipientId, user.id)),
    ),
  );
}

export async function GET(request: Request) {
  const db = getDb() as any;
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!user.workspaceId || user.role === "CLIENT") return Response.json({ unreadCount: 0 }, { headers });

  const [state] = await db.select({ lastReadMessageId: chatReadStates.lastReadMessageId })
    .from(chatReadStates)
    .where(eq(chatReadStates.userId, user.id))
    .limit(1);
  const lastRead = Number(state?.lastReadMessageId ?? 0);
  const [row] = await db.select({ count: sql<number>`count(*)` })
    .from(messages)
    .where(visibleIncomingFilter(user, lastRead));

  return Response.json({ unreadCount: Number(row?.count ?? 0), lastReadMessageId: lastRead }, { headers });
}

export async function POST(request: Request) {
  const db = getDb() as any;
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!user.workspaceId || user.role === "CLIENT") return Response.json({ unreadCount: 0 }, { headers });

  const [latest] = await db.select({ id: sql<number>`coalesce(max(${messages.id}), 0)` })
    .from(messages)
    .where(and(
      eq(messages.workspaceId, user.workspaceId),
      ne(messages.senderId, user.id),
      or(
        eq(messages.messageKind, "group"),
        and(eq(messages.messageKind, "private"), eq(messages.recipientId, user.id)),
      ),
    ));
  const lastReadMessageId = Number(latest?.id ?? 0);
  const now = new Date();

  await db.insert(chatReadStates).values({
    workspaceId: user.workspaceId,
    userId: user.id,
    lastReadMessageId,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: chatReadStates.userId,
    set: { workspaceId: user.workspaceId, lastReadMessageId, updatedAt: now },
  });

  return Response.json({ ok: true, unreadCount: 0, lastReadMessageId }, { headers });
}
