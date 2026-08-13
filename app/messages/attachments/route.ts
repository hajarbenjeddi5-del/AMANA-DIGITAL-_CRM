import path from "node:path";
import { authenticate, unauthorized } from "@/lib/auth";
import { getDb } from "@/db";
import { hasStorageCapacity } from "@/lib/storage-quota";

export const dynamic = "force-dynamic";
const MAX_FILE_SIZE = 5 * 1024 ** 2;
// Replaces the historical MAX_FILE_SIZE = 25 * 1024 ** 2 policy.
const ALLOWED_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg", "pdf", "doc", "docx",
  "xls", "xlsx", "ppt", "pptx", "txt", "csv", "zip", "webm", "ogg",
  "mp3", "m4a", "wav",
]);

function isWorkerRuntime() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function r2Bucket() {
  if (!isWorkerRuntime()) return null;
  const runtime = (await import("cloudflare:workers")).env as { FILES?: R2Bucket };
  return runtime.FILES ?? null;
}

function isTeamMember(role: string) {
  return role !== "CLIENT";
}

function attachmentType(file: File): "image" | "audio" | "file" {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/") || /\.(webm|ogg|mp3|m4a|wav)$/i.test(file.name)) return "audio";
  return "file";
}

export async function POST(request: Request) {
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!isTeamMember(user.role)) return unauthorized(403);

  const form = await request.formData();
  const upload = form.get("file");
  if (!(upload instanceof File) || upload.size === 0) return Response.json({ error: "Choose a file to upload." }, { status: 400 });
  if (upload.size > MAX_FILE_SIZE) return Response.json({ error: "Chat attachments are limited to 5 MB." }, { status: 413 });
  if (!user.workspaceId || !(await hasStorageCapacity(getDb() as any, user.workspaceId, upload.size)).allowed) return Response.json({ error: "The workspace storage limit has been reached." }, { status: 507 });
  const extension = upload.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(extension)) return Response.json({ error: "This file type is not supported in Team Chat." }, { status: 415 });

  const safeName = upload.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const key = `chat-attachments/${user.id}/${crypto.randomUUID()}-${safeName}`;
  const bytes = await upload.arrayBuffer();
  const bucket = await r2Bucket();
  if (bucket) {
    try {
      await bucket.put(key, bytes, { httpMetadata: { contentType: upload.type || "application/octet-stream" } });
    } catch (error) {
      console.error("R2 chat attachment upload failed.", error);
      return Response.json({ error: "Attachment storage is temporarily unavailable." }, { status: 502 });
    }
  } else {
    if (isWorkerRuntime()) {
      return Response.json({ error: "Attachment uploads require the Cloudflare R2 FILES binding in production." }, { status: 503 });
    }
    const { mkdir, writeFile } = await import("node:fs/promises");
    const target = path.resolve(process.cwd(), "public", key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, new Uint8Array(bytes));
  }

  return Response.json({
    attachmentUrl: `/api/messages/attachments?key=${encodeURIComponent(key)}`,
    attachmentKey: key,
    attachmentType: attachmentType(upload),
    attachmentName: upload.name,
    attachmentSize: upload.size,
  }, { status: 201 });
}

export async function GET(request: Request) {
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!isTeamMember(user.role)) return unauthorized(403);
  const url = new URL(request.url);
  const key = url.searchParams.get("key") ?? "";
  if (!key.startsWith("chat-attachments/") || key.includes("..")) return Response.json({ error: "Invalid attachment." }, { status: 400 });

  const bucket = await r2Bucket();
  if (bucket) {
    const object = await bucket.get(key);
    if (!object) return Response.json({ error: "Attachment not found." }, { status: 404 });
    return new Response(object.body, { headers: { "content-type": object.httpMetadata?.contentType ?? "application/octet-stream", "cache-control": "private, no-store" } });
  }
  try {
    const { readFile } = await import("node:fs/promises");
    const bytes = await readFile(path.resolve(process.cwd(), "public", key));
    return new Response(bytes, { headers: { "content-type": "application/octet-stream", "cache-control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Attachment not found." }, { status: 404 });
  }
}
