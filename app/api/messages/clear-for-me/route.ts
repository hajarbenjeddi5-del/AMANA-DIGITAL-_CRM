import { and, desc, eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { messages, messageThreadClears, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const db = getDb() as any;
    await ensureSeeded(db);
    const user = await authenticate(request);
    if (!user) return unauthorized();
    if (user.role === "CLIENT" || !user.workspaceId) return unauthorized(403);

    const body = await request.json().catch(() => ({})) as { peerId?: unknown };
    const peerId = Number(body.peerId) || 0;
    if (!peerId || peerId === user.id) {
      return Response.json({ error: "Choose a valid private conversation." }, { status: 400 });
    }

    const [peer] = await db.select().from(users).where(and(
      eq(users.id, peerId),
      eq(users.workspaceId, user.workspaceId),
    )).limit(1);
    if (!peer || peer.disabled || peer.role === "CLIENT") {
      return Response.json({ error: "Direct-message recipient not found." }, { status: 404 });
    }

    const [latest] = await db.select({ id: messages.id }).from(messages).where(and(
      eq(messages.workspaceId, user.workspaceId),
      eq(messages.messageKind, "private"),
      or(
        and(eq(messages.senderId, user.id), eq(messages.recipientId, peerId)),
        and(eq(messages.senderId, peerId), eq(messages.recipientId, user.id)),
      ),
    )).orderBy(desc(messages.id)).limit(1);

    if (!latest) return Response.json({ success: true, clearedThroughMessageId: 0 });

    await db.insert(messageThreadClears).values({
      workspaceId: user.workspaceId,
      userId: user.id,
      peerId,
      clearedThroughMessageId: latest.id,
      clearedAt: new Date(),
    }).onConflictDoUpdate({
      target: [messageThreadClears.userId, messageThreadClears.peerId],
      set: { clearedThroughMessageId: latest.id, clearedAt: new Date(), workspaceId: user.workspaceId },
    });

    return Response.json({ success: true, clearedThroughMessageId: latest.id }, {
      headers: { "cache-control": "private, no-store, no-cache, max-age=0" },
    });
  } catch (error) {
    console.error("Unable to clear private conversation for current user.", error);
    return Response.json({ error: "Unable to clear this conversation for you." }, { status: 500 });
  }
}
