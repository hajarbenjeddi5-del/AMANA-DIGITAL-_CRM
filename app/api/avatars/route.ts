import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { activityLogs, files, users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";
import { hasStorageCapacity } from "@/lib/storage-quota";

export const dynamic = "force-dynamic";
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

function isWorkerRuntime() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function r2Bucket() {
  if (!isWorkerRuntime()) return null;
  try {
    const runtime = (await import("cloudflare:workers")).env as { FILES?: R2Bucket };
    return runtime.FILES ?? null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb() as any;
    await ensureSeeded(db);
    const user = await authenticate(request);
    if (!user) return unauthorized();

    let form: FormData;
    try {
      form = await request.formData();
    } catch (error) {
      console.error("Unable to parse avatar multipart form.", error);
      return Response.json({ error: "The uploaded form could not be processed." }, { status: 400 });
    }

    const upload = form.get("file");
    if (!(upload instanceof File)) return Response.json({ error: "Please choose a profile picture." }, { status: 400 });
    if (!upload.size) return Response.json({ error: "The selected image is empty." }, { status: 400 });
    if (!upload.type.startsWith("image/")) return Response.json({ error: "Profile pictures must be image files." }, { status: 415 });
    if (upload.size > MAX_AVATAR_SIZE) return Response.json({ error: "Profile pictures are limited to 5 MB." }, { status: 413 });
    if (!user.workspaceId) return Response.json({ error: "Your account is not attached to a workspace." }, { status: 400 });

    const capacity = await hasStorageCapacity(db, user.workspaceId, upload.size);
    if (!capacity.allowed) return Response.json({ error: "The workspace storage limit has been reached." }, { status: 507 });

    const safeName = upload.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 180) || "avatar";
    const key = `avatars/${user.id}/${crypto.randomUUID()}-${safeName}`;
    const bytes = await upload.arrayBuffer();
    const bucket = await r2Bucket();

    if (bucket) {
      try {
        await bucket.put(key, bytes, { httpMetadata: { contentType: upload.type || "application/octet-stream" } });
      } catch (error) {
        console.error("R2 avatar upload failed.", error);
        return Response.json({ error: "Profile picture storage is temporarily unavailable." }, { status: 502 });
      }
    } else {
      if (isWorkerRuntime()) {
        return Response.json({
          error: "Profile picture uploads require the Cloudflare R2 FILES binding in production."
        }, { status: 503 });
      }

      try {
        const { mkdir, writeFile } = await import("node:fs/promises");
        const target = path.resolve(process.cwd(), "public", key);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, new Uint8Array(bytes));
      } catch (error) {
        console.error("Local avatar storage failed.", error);
        return Response.json({ error: "Unable to save the profile picture." }, { status: 500 });
      }
    }

    const [created] = await db.insert(files).values({
      workspaceId: user.workspaceId,
      uploadedBy: user.id,
      assetType: "avatar",
      name: upload.name,
      mimeType: upload.type,
      sizeBytes: upload.size,
      category: "Profile Avatar",
      approvalStatus: "Approved",
      visibility: "Internal Only",
      r2Key: key,
      createdAt: new Date(),
    }).returning();

    if (!created) return Response.json({ error: "The profile picture could not be registered." }, { status: 500 });

    const avatarUrl = `/api/files?downloadId=${created.id}&preview=1`;
    await db.update(users).set({ avatarUrl }).where(eq(users.id, user.id));

    try {
      await db.insert(activityLogs).values({
        workspaceId: user.workspaceId,
        userId: user.id,
        action: "avatar_uploaded",
        entityType: "users",
        entityId: user.id,
        details: JSON.stringify({ fileId: created.id }),
        createdAt: new Date(),
      });
    } catch (error) {
      console.warn("Unable to record avatar upload activity.", error);
    }

    return Response.json({ id: created.id, avatarUrl }, {
      status: 201,
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    console.error("Avatar upload failed.", error);
    return Response.json({
      error: "The profile picture could not be uploaded. Please try again."
    }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
