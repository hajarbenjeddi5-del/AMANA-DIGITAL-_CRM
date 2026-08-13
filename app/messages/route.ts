import { and, desc, eq, gt, inArray, lt, or } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { messageReactions, messages, messageThreadClears, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";
import { NotificationService } from "@/lib/services/notification-service";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;
const noStoreHeaders = {
  "cache-control": "private, no-store, no-cache, max-age=0, must-revalidate",
  "vary": "Cookie",
};

function isInternalTeamMember(role: string) {
  return role !== "CLIENT";
}

async function resolvePeer(db: any, currentUserId: number, peerId: number) {
  if (!peerId || peerId === currentUserId) return null;
  const [peer] = await db.select().from(users).where(eq(users.id, peerId)).limit(1);
  return peer && !peer.disabled && isInternalTeamMember(peer.role) ? peer : null;
}

function canReadMessage(message: any, userId: number, workspaceId: number) {
  if (!message || message.workspaceId !== workspaceId) return false;
  if (message.messageKind === "group") return true;
  return message.senderId === userId || message.recipientId === userId;
}

function sameConversation(message: any, userId: number, peerId: number) {
  if (!message) return false;
  if (!peerId) return message.messageKind === "group";
  return message.messageKind === "private" && (
    (message.senderId === userId && message.recipientId === peerId) ||
    (message.senderId === peerId && message.recipientId === userId)
  );
}

async function sourcePreviewMap(db: any, sourceIds: number[]) {
  if (!sourceIds.length) return new Map<number, any>();
  const rows = await db.select({
    id: messages.id,
    content: messages.content,
    attachmentType: messages.attachmentType,
    attachmentName: messages.attachmentName,
    deletedAt: messages.deletedAt,
    senderName: users.name,
  })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(inArray(messages.id, sourceIds));
  return new Map(rows.map((row: any) => [row.id, row]));
}

async function reactionMap(db: any, messageIds: number[], currentUserId: number) {
  if (!messageIds.length) return new Map<number, any[]>();
  const rows = await db.select({
    messageId: messageReactions.messageId,
    userId: messageReactions.userId,
    emoji: messageReactions.emoji,
  }).from(messageReactions).where(inArray(messageReactions.messageId, messageIds));
  const grouped = new Map<number, Map<string, { emoji: string; count: number; reactedByMe: boolean }>>();
  for (const row of rows as any[]) {
    if (!grouped.has(row.messageId)) grouped.set(row.messageId, new Map());
    const byEmoji = grouped.get(row.messageId)!;
    const current = byEmoji.get(row.emoji) ?? { emoji: row.emoji, count: 0, reactedByMe: false };
    current.count += 1;
    if (row.userId === currentUserId) current.reactedByMe = true;
    byEmoji.set(row.emoji, current);
  }
  return new Map([...grouped.entries()].map(([id, values]) => [id, [...values.values()]]));
}

export async function GET(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!isInternalTeamMember(user.role) || !user.workspaceId) return unauthorized(403);

  const url = new URL(request.url);
  const requestedLimit = Number(url.searchParams.get("limit")) || PAGE_SIZE;
  const limit = Math.min(Math.max(requestedLimit, 1), PAGE_SIZE);
  const cursor = Number(url.searchParams.get("cursor")) || null;
  const peerId = Number(url.searchParams.get("peerId")) || 0;
  const peer = peerId ? await resolvePeer(db, user.id, peerId) : null;
  if (peerId && !peer) return Response.json({ error: "Direct-message recipient not found." }, { status: 404 });

  const conversationFilter = peer
    ? and(
        eq(messages.workspaceId, user.workspaceId),
        eq(messages.messageKind, "private"),
        or(
          and(eq(messages.senderId, user.id), eq(messages.recipientId, peer.id)),
          and(eq(messages.senderId, peer.id), eq(messages.recipientId, user.id)),
        ),
      )
    : and(eq(messages.workspaceId, user.workspaceId), eq(messages.messageKind, "group"));

  let clearedThroughMessageId = 0;
  if (peer) {
    const [clearMarker] = await db.select({ clearedThroughMessageId: messageThreadClears.clearedThroughMessageId })
      .from(messageThreadClears)
      .where(and(eq(messageThreadClears.userId, user.id), eq(messageThreadClears.peerId, peer.id)))
      .limit(1);
    clearedThroughMessageId = clearMarker?.clearedThroughMessageId ?? 0;
  }

  const visibilityFilter = peer && clearedThroughMessageId
    ? and(conversationFilter, gt(messages.id, clearedThroughMessageId))
    : conversationFilter;
  const where = cursor ? and(visibilityFilter, lt(messages.id, cursor)) : visibilityFilter;

  const rows = await db.select({
    id: messages.id,
    senderId: messages.senderId,
    recipientId: messages.recipientId,
    messageKind: messages.messageKind,
    content: messages.content,
    attachmentUrl: messages.attachmentUrl,
    attachmentType: messages.attachmentType,
    attachmentName: messages.attachmentName,
    attachmentSize: messages.attachmentSize,
    attachmentDuration: messages.attachmentDuration,
    replyToMessageId: messages.replyToMessageId,
    forwardedFromMessageId: messages.forwardedFromMessageId,
    deletedAt: messages.deletedAt,
    createdAt: messages.createdAt,
    senderName: users.name,
    senderAvatarUrl: users.avatarUrl,
  })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(where)
    .orderBy(desc(messages.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);
  const pageIds = pageRows.map((row: any) => row.id);
  const sourceIds = [...new Set(pageRows.flatMap((row: any) => [row.replyToMessageId, row.forwardedFromMessageId]).filter(Boolean))] as number[];
  const [sources, reactions] = await Promise.all([
    sourcePreviewMap(db, sourceIds),
    reactionMap(db, pageIds, user.id),
  ]);

  const preview = (sourceId: number | null | undefined) => {
    if (!sourceId || (peer && clearedThroughMessageId && sourceId <= clearedThroughMessageId)) return null;
    const source = sources.get(sourceId);
    if (!source) return null;
    return source.deletedAt ? { id: source.id, senderName: source.senderName ?? "Team member", content: "", deletedAt: source.deletedAt } : {
      id: source.id,
      senderName: source.senderName ?? "Team member",
      content: source.content ?? "",
      attachmentType: source.attachmentType ?? null,
      attachmentName: source.attachmentName ?? null,
      deletedAt: null,
    };
  };

  const page = pageRows.map((row: any) => {
    const base = {
      ...row,
      replyPreview: preview(row.replyToMessageId),
      forwardedFrom: preview(row.forwardedFromMessageId),
      reactions: reactions.get(row.id) ?? [],
    };
    return row.deletedAt ? {
      ...base,
      content: "",
      attachmentUrl: null,
      attachmentType: null,
      attachmentName: null,
      attachmentSize: null,
      attachmentDuration: null,
    } : base;
  });

  return Response.json({
    messages: page,
    nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
    conversation: peer ? { kind: "private", peer: { id: peer.id, name: peer.name, avatarUrl: peer.avatarUrl } } : { kind: "group" },
  }, { headers: noStoreHeaders });
}

export async function POST(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!isInternalTeamMember(user.role) || !user.workspaceId) return unauthorized(403);

  const body = await request.json().catch(() => ({})) as {
    content?: unknown;
    recipientId?: unknown;
    replyToMessageId?: unknown;
    forwardMessageId?: unknown;
    attachmentUrl?: unknown;
    attachmentKey?: unknown;
    attachmentType?: unknown;
    attachmentName?: unknown;
    attachmentSize?: unknown;
    attachmentDuration?: unknown;
  };
  const recipientId = Number(body.recipientId) || 0;
  const peer = recipientId ? await resolvePeer(db, user.id, recipientId) : null;
  if (recipientId && !peer) return Response.json({ error: "Direct-message recipient not found." }, { status: 404 });

  const replyToMessageId = Number(body.replyToMessageId) || 0;
  let replySource: any = null;
  if (replyToMessageId) {
    [replySource] = await db.select().from(messages).where(eq(messages.id, replyToMessageId)).limit(1);
    if (!replySource || replySource.workspaceId !== user.workspaceId || replySource.deletedAt || !sameConversation(replySource, user.id, peer?.id ?? 0)) {
      return Response.json({ error: "The message you are replying to is unavailable in this conversation." }, { status: 400 });
    }
  }

  const forwardMessageId = Number(body.forwardMessageId) || 0;
  let forwardSource: any = null;
  if (forwardMessageId) {
    [forwardSource] = await db.select().from(messages).where(eq(messages.id, forwardMessageId)).limit(1);
    if (!forwardSource || forwardSource.deletedAt || !canReadMessage(forwardSource, user.id, user.workspaceId)) {
      return Response.json({ error: "The message you are forwarding is unavailable." }, { status: 400 });
    }
  }

  let content = typeof body.content === "string" ? body.content.trim() : "";
  let attachmentUrl = typeof body.attachmentUrl === "string" ? body.attachmentUrl.trim() : "";
  let attachmentKey = typeof body.attachmentKey === "string" ? body.attachmentKey.trim() : "";
  let attachmentType = ["image", "file", "audio"].includes(String(body.attachmentType)) ? String(body.attachmentType) as "image" | "file" | "audio" : null;
  let attachmentName = typeof body.attachmentName === "string" ? body.attachmentName.trim().slice(0, 255) : "";
  let attachmentSize = Number(body.attachmentSize) || null;
  let attachmentDuration = attachmentType === "audio" ? Math.max(0, Math.round(Number(body.attachmentDuration) || 0)) : null;

  if (forwardSource) {
    content = String(forwardSource.content ?? "");
    attachmentUrl = String(forwardSource.attachmentUrl ?? "");
    attachmentKey = String(forwardSource.attachmentKey ?? "");
    attachmentType = forwardSource.attachmentType ?? null;
    attachmentName = String(forwardSource.attachmentName ?? "");
    attachmentSize = forwardSource.attachmentSize ?? null;
    attachmentDuration = forwardSource.attachmentDuration ?? null;
  }

  if (content.length > 2000) return Response.json({ error: "Messages are limited to 2,000 characters." }, { status: 400 });
  const hasAttachment = Boolean(attachmentUrl && attachmentKey && attachmentType && attachmentName && attachmentSize);
  if (!content && !hasAttachment) return Response.json({ error: "Add a message or attachment before sending." }, { status: 400 });
  if (attachmentUrl.length > 2048) return Response.json({ error: "Attachment URL is too long." }, { status: 400 });
  const validAttachmentUrl = attachmentUrl.startsWith("/api/messages/attachments?key=") || attachmentUrl.startsWith("/messages/attachments?key=");
  if (hasAttachment && (!attachmentKey.startsWith("chat-attachments/") || !validAttachmentUrl)) {
    return Response.json({ error: "Invalid chat attachment." }, { status: 400 });
  }
  if (attachmentSize && attachmentSize > 25 * 1024 ** 2) return Response.json({ error: "Attachments are limited to 25 MB." }, { status: 413 });

  const [created] = await db.insert(messages).values({
    workspaceId: user.workspaceId,
    senderId: user.id,
    recipientId: peer?.id ?? null,
    messageKind: peer ? "private" : "group",
    content,
    attachmentUrl: attachmentUrl || null,
    attachmentKey: hasAttachment ? attachmentKey : null,
    attachmentType: hasAttachment ? attachmentType : null,
    attachmentName: hasAttachment ? attachmentName : null,
    attachmentSize: hasAttachment ? attachmentSize : null,
    attachmentDuration,
    replyToMessageId: replySource?.id ?? null,
    forwardedFromMessageId: forwardSource?.id ?? null,
    createdAt: new Date(),
  }).returning();

  try {
    const service = new NotificationService(db);
    if (peer) await service.notifyPrivateChatRecipient(user.id, peer.id, user.name, content, hasAttachment ? attachmentType : null);
    else await service.notifyTeamChatRecipients(user.id, user.name, content, hasAttachment ? attachmentType : null);
  } catch (error) {
    console.warn("Unable to create chat notifications; message was saved.", error);
  }

  const replyPreview = replySource ? {
    id: replySource.id,
    senderName: replySource.senderId === user.id ? user.name : "Team member",
    content: replySource.content ?? "",
    attachmentType: replySource.attachmentType ?? null,
    attachmentName: replySource.attachmentName ?? null,
  } : null;
  const forwardedFrom = forwardSource ? {
    id: forwardSource.id,
    senderName: "Original sender",
    content: forwardSource.content ?? "",
    attachmentType: forwardSource.attachmentType ?? null,
    attachmentName: forwardSource.attachmentName ?? null,
  } : null;

  return Response.json({ ...created, senderName: user.name, senderAvatarUrl: user.avatarUrl, replyPreview, forwardedFrom, reactions: [] }, { status: 201, headers: noStoreHeaders });
}
