import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { messageReactions, messages } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";

const ALLOWED_REACTIONS = new Set(["👍", "❤️", "😂", "🎉", "👀", "🙏"]);

function canReadMessage(message: any, userId: number, workspaceId: number) {
  if (!message || message.workspaceId !== workspaceId) return false;
  if (message.messageKind === "group") return true;
  return message.senderId === userId || message.recipientId === userId;
}

async function summarize(db: any, messageId: number, userId: number) {
  const rows = await db.select().from(messageReactions).where(eq(messageReactions.messageId, messageId));
  const map = new Map<string, { emoji: string; count: number; reactedByMe: boolean }>();
  for (const row of rows as any[]) {
    const current = map.get(row.emoji) ?? { emoji: row.emoji, count: 0, reactedByMe: false };
    current.count += 1;
    if (row.userId === userId) current.reactedByMe = true;
    map.set(row.emoji, current);
  }
  return [...map.values()];
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!user.workspaceId || user.role === "CLIENT") return unauthorized(403);

  const { id } = await context.params;
  const messageId = Number(id);
  if (!Number.isInteger(messageId) || messageId <= 0) return Response.json({ error: "Invalid message." }, { status: 400 });

  const body = await request.json().catch(() => ({})) as { emoji?: unknown };
  const emoji = typeof body.emoji === "string" ? body.emoji.trim() : "";
  if (!ALLOWED_REACTIONS.has(emoji)) return Response.json({ error: "Unsupported reaction." }, { status: 400 });

  const db = getDb() as any;
  const [message] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!message || message.deletedAt || !canReadMessage(message, user.id, user.workspaceId)) {
    return Response.json({ error: "Message not found." }, { status: 404 });
  }

  const [existing] = await db.select().from(messageReactions).where(and(
    eq(messageReactions.messageId, messageId),
    eq(messageReactions.userId, user.id),
    eq(messageReactions.emoji, emoji),
  )).limit(1);

  if (existing) {
    await db.delete(messageReactions).where(eq(messageReactions.id, existing.id));
  } else {
    await db.insert(messageReactions).values({ messageId, userId: user.id, emoji, createdAt: new Date() });
  }

  return Response.json({ reactions: await summarize(db, messageId, user.id) }, { headers: { "cache-control": "private, no-store" } });
}
