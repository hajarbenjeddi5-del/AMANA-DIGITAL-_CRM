import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { activityLogs, fileShares, files } from "@/db/schema";

export const dynamic = "force-dynamic";

function isWorkerRuntime() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  if (!token) return Response.json({ error: "Share token is required." }, { status: 400 });
  const db = getDb() as any;
  const [share] = await db.select().from(fileShares).where(eq(fileShares.tokenHash, await hashToken(token)));
  if (!share || share.revokedAt || (share.expiresAt && +new Date(share.expiresAt) <= Date.now())) return Response.json({ error: "This secure link is invalid or expired." }, { status: 410 });
  const [metadata] = await db.select().from(files).where(eq(files.id, share.fileId));
  if (!metadata || metadata.visibility !== "Public Share") return Response.json({ error: "This file is no longer shared." }, { status: 403 });

  let body: BodyInit;
  if (isWorkerRuntime()) {
    const runtime = (await import("cloudflare:workers")).env as { FILES?: R2Bucket };
    const object = await runtime.FILES?.get(metadata.r2Key);
    if (!object) return Response.json({ error: "Stored object not found." }, { status: 404 });
    body = object.body;
  } else {
    const { readFile } = await import("node:fs/promises");
    body = await readFile(path.resolve(process.cwd(), "public", metadata.r2Key));
  }
  await db.insert(activityLogs).values({ workspaceId: metadata.workspaceId, action: "public_file_downloaded", entityType: "files", entityId: metadata.id, clientId: metadata.clientId, projectId: metadata.projectId, createdAt: new Date() });
  return new Response(body, { headers: { "content-type": metadata.mimeType, "content-disposition": `inline; filename="${metadata.name}"`, "cache-control": "private, no-store" } });
}
