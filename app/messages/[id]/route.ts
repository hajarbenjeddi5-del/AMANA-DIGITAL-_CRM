import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { messages } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";

function isWorkerRuntime() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function removeAttachment(key: string) {
  if (!key.startsWith("chat-attachments/") || key.includes("..")) return;
  if (isWorkerRuntime()) {
    const runtime = (await import("cloudflare:workers")).env as { FILES?: R2Bucket };
    await runtime.FILES?.delete(key);
    return;
  }
  const { unlink } = await import("node:fs/promises");
  await unlink(path.resolve(process.cwd(), "public", key)).catch(() => undefined);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (user.role === "CLIENT") return unauthorized(403);
  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Invalid message ID." }, { status: 400 });

  const db = getDb() as any;
  const [message] = await db.select().from(messages).where(eq(messages.id, id));
  if (!message) return Response.json({ error: "Message not found." }, { status: 404 });
  if (message.senderId !== user.id) return Response.json({ error: "You can only delete your own messages." }, { status: 403 });
  if (message.deletedAt) return Response.json({ ...message, content: "", attachmentUrl: null, attachmentKey: null });

  if (message.attachmentKey) {
    const references = await db.select({ id: messages.id }).from(messages).where(eq(messages.attachmentKey, message.attachmentKey)).limit(2);
    if (!references.some((row: any) => row.id !== message.id)) await removeAttachment(message.attachmentKey);
  }
  const [deleted] = await db.update(messages).set({
    content: "",
    attachmentUrl: null,
    attachmentKey: null,
    attachmentType: null,
    attachmentName: null,
    attachmentSize: null,
    attachmentDuration: null,
    deletedAt: new Date(),
  }).where(eq(messages.id, id)).returning();
  return Response.json(deleted, { headers: { "cache-control": "private, no-store" } });
}
