import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { activityLogs, fileApprovals, fileComments, fileShares, fileTags, fileVersions, files, projects, tasks } from "@/db/schema";
import { authenticate, canMutate, isEmployeeRole, unauthorized } from "@/lib/auth";
import { storageBreakdown, summarizeStorage } from "@/lib/services/media-service";
import { hasStorageCapacity } from "@/lib/storage-quota";

export const dynamic = "force-dynamic";
const privileged = (role: string) => ["ADMIN", "PROJECT_MANAGER"].includes(role);
const MAX_UPLOAD_BYTES = 5 * 1024 ** 2;

async function employeeAssetAccess(db: any, user: any, metadata: any) {
  if (!isEmployeeRole(user.role)) return true;
  if (metadata.uploadedBy === user.id || metadata.assignedTo === user.id) return true;
  if (metadata.taskId) {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, metadata.taskId));
    if (task?.workspaceId === user.workspaceId && task.assignedTo === user.id) return true;
  }
  if (metadata.projectId) {
    const [project] = await db.select().from(projects).where(eq(projects.id, metadata.projectId));
    if (project?.workspaceId === user.workspaceId && project.assignedTo === user.id) return true;
  }
  return false;
}

function isWorkerRuntime() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function r2Bucket() {
  if (!isWorkerRuntime()) return null;
  const runtime = (await import("cloudflare:workers")).env as { FILES?: R2Bucket };
  return runtime.FILES ?? null;
}

export async function GET(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  const url = new URL(request.url);
  const downloadId = Number(url.searchParams.get("downloadId"));
  if (!downloadId) {
    const detailsId = Number(url.searchParams.get("detailsId"));
    if (detailsId) {
      const [metadata] = await db.select().from(files).where(eq(files.id, detailsId));
      if (!metadata || metadata.assetType !== "asset" || metadata.workspaceId !== user.workspaceId || !(await employeeAssetAccess(db, user, metadata)) || (user.role === "CLIENT" && metadata.clientId !== user.clientId)) return unauthorized(403);
      const [versions, tags, approvals, comments, shares] = await Promise.all([
        db.select().from(fileVersions), db.select().from(fileTags), db.select().from(fileApprovals),
        db.select().from(fileComments), db.select().from(fileShares),
      ]);
      return Response.json({
        file: metadata,
        versions: versions.filter((row: any) => row.fileId === detailsId).sort((a: any, b: any) => b.versionNumber - a.versionNumber),
        tags: tags.filter((row: any) => row.fileId === detailsId).map((row: any) => row.tag),
        approvals: approvals.filter((row: any) => row.fileId === detailsId).sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)),
        comments: comments.filter((row: any) => row.fileId === detailsId).sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)),
        shares: privileged(user.role) ? shares.filter((row: any) => row.fileId === detailsId).map((row: any) => ({ id: row.id, expiresAt: row.expiresAt, revokedAt: row.revokedAt, createdAt: row.createdAt })) : [],
      });
    }
    const [rows, tags, versions] = await Promise.all([db.select().from(files), db.select().from(fileTags), db.select().from(fileVersions)]);
    // Media Center is deliberately asset-only. Profile images share the
    // metadata table but are never part of asset queries or analytics.
    const workspaceAssets = rows.filter((row: any) => row.assetType === "asset" && row.workspaceId === user.workspaceId && (user.role !== "CLIENT" || (row.clientId === user.clientId && ["Client Visible", "Public Share"].includes(row.visibility))));
    const visible = isEmployeeRole(user.role)
      ? (await Promise.all(workspaceAssets.map(async (row: any) => await employeeAssetAccess(db, user, row) ? row : null))).filter(Boolean)
      : workspaceAssets;
    if (url.searchParams.get("analytics") === "1") {
      const storage = summarizeStorage(visible);
      const recentDownloads = (await db.select().from(activityLogs)).filter((row: any) => row.workspaceId === user.workspaceId && row.action === "file_downloaded").sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5);
      return Response.json({ ...storage, byClient: storageBreakdown(visible, "clientId"), byProject: storageBreakdown(visible, "projectId"), byType: storageBreakdown(visible, "mimeType"), recentUploads: visible.sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5), awaitingApproval: visible.filter((row: any) => row.approvalStatus === "Review"), mostActiveProjects: storageBreakdown(visible, "projectId").slice(0, 5), recentDownloads });
    }
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    const status = url.searchParams.get("status");
    const category = url.searchParams.get("category");
    const assignedTo = Number(url.searchParams.get("assignedTo"));
    const clientId = Number(url.searchParams.get("clientId"));
    const projectId = Number(url.searchParams.get("projectId"));
    const tag = (url.searchParams.get("tag") ?? "").toLowerCase();
    const dateFrom = url.searchParams.get("dateFrom");
    const dateTo = url.searchParams.get("dateTo");
    return Response.json(visible.map((row: any) => ({ ...row, tags: tags.filter((item: any) => item.fileId === row.id).map((item: any) => item.tag), versionCount: versions.filter((item: any) => item.fileId === row.id).length })).filter((row: any) => (!query || `${row.name} ${row.description ?? ""} ${row.tags.join(" ")}`.toLowerCase().includes(query)) && (!status || row.approvalStatus === status) && (!category || row.category === category) && (!assignedTo || row.assignedTo === assignedTo) && (!clientId || row.clientId === clientId) && (!projectId || row.projectId === projectId) && (!tag || row.tags.some((item: string) => item.toLowerCase().includes(tag))) && (!dateFrom || +new Date(row.createdAt) >= +new Date(dateFrom)) && (!dateTo || +new Date(row.createdAt) <= +new Date(`${dateTo}T23:59:59.999`))));
  }

  const [metadata] = await db.select().from(files).where(eq(files.id, downloadId));
  if (!metadata) return Response.json({ error: "File not found." }, { status: 404 });
  // Avatars are shared identity images inside the authenticated agency team.
  // They remain excluded from Media Center, but every internal teammate in the
  // same workspace must be able to render them in chat, tasks and staff cards.
  const canReadAvatar = metadata.assetType === "avatar" && user.role !== "CLIENT";
  if (metadata.workspaceId !== user.workspaceId || (!canReadAvatar && !(await employeeAssetAccess(db, user, metadata))) || (!canReadAvatar && user.role === "CLIENT" && (metadata.clientId !== user.clientId || !["Client Visible", "Public Share"].includes(metadata.visibility)))) return unauthorized(403);
  const bucket = await r2Bucket();
  if (bucket) {
    const object = await bucket.get(metadata.r2Key);
    if (!object) return Response.json({ error: "Stored object not found." }, { status: 404 });
    await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "file_downloaded", entityType: "files", entityId: metadata.id, clientId: metadata.clientId, projectId: metadata.projectId, createdAt: new Date() });
    return new Response(object.body, { headers: { "content-type": metadata.mimeType, "content-disposition": `${url.searchParams.get("preview") === "1" ? "inline" : "attachment"}; filename="${metadata.name}"` } });
  }

  const { readFile } = await import("node:fs/promises");
  const bytes = await readFile(path.resolve(process.cwd(), "public", metadata.r2Key));
  await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "file_downloaded", entityType: "files", entityId: metadata.id, clientId: metadata.clientId, projectId: metadata.projectId, createdAt: new Date() });
  return new Response(bytes, { headers: { "content-type": metadata.mimeType, "content-disposition": `${url.searchParams.get("preview") === "1" ? "inline" : "attachment"}; filename="${metadata.name}"` } });
}

export async function POST(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!canMutate(user.role, "files", "POST")) return unauthorized(403);
  const form = await request.formData();
  const upload = form.get("file");
  if (!(upload instanceof File)) return Response.json({ error: "A file is required." }, { status: 400 });
  if (upload.size > MAX_UPLOAD_BYTES) return Response.json({ error: "Uploads are limited to 5 MB. Compress the file and try again." }, { status: 413 });
  if (!user.workspaceId || !(await hasStorageCapacity(db, user.workspaceId, upload.size)).allowed) return Response.json({ error: "The 10 GB workspace storage limit has been reached. Run storage cleanup before uploading." }, { status: 507 });
  const requestedProjectId = Number(form.get("projectId")) || null;
  const requestedTaskId = Number(form.get("taskId")) || null;
  if (isEmployeeRole(user.role)) {
    if (!requestedProjectId && !requestedTaskId) return Response.json({ error: "Employees must attach uploads to an assigned task or project." }, { status: 400 });
    const permitted = await employeeAssetAccess(db, user, { projectId: requestedProjectId, taskId: requestedTaskId });
    if (!permitted) return unauthorized(403);
  }
  const safeName = upload.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const key = `uploads/${crypto.randomUUID()}-${safeName}`;
  const bytes = await upload.arrayBuffer();
  const bucket = await r2Bucket();

  if (bucket) {
    await bucket.put(key, bytes, { httpMetadata: { contentType: upload.type || "application/octet-stream" } });
  } else {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const target = path.resolve(process.cwd(), "public", key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, new Uint8Array(bytes));
  }

  const existingId = Number(form.get("fileId")) || null;
  const [existing] = existingId ? await db.select().from(files).where(eq(files.id, existingId)) : [];
  if (existing && (existing.workspaceId !== user.workspaceId || (!privileged(user.role) && existing.uploadedBy !== user.id))) return unauthorized(403);
  if (existing && !(await employeeAssetAccess(db, user, existing))) return unauthorized(403);
  if (existing && existing.assetType !== "asset") return Response.json({ error: "Avatar records cannot be managed as media assets." }, { status: 400 });
  const priorVersions = existing ? (await db.select().from(fileVersions)).filter((row: any) => row.fileId === existing.id) : [];
  const nextVersion = existing ? Math.max(existing.version, ...priorVersions.map((row: any) => row.versionNumber), 0) + 1 : Number(form.get("version")) || 1;
  const values = {
    clientId: form.has("clientId") ? Number(form.get("clientId")) || null : existing?.clientId ?? null,
    projectId: form.has("projectId") ? Number(form.get("projectId")) || null : existing?.projectId ?? null,
    taskId: form.has("taskId") ? Number(form.get("taskId")) || null : existing?.taskId ?? null,
    uploadedBy: existing?.uploadedBy ?? user.id,
    assignedTo: form.has("assignedTo") ? Number(form.get("assignedTo")) || null : existing?.assignedTo ?? null,
    assetType: "asset",
    name: upload.name,
    mimeType: upload.type || "application/octet-stream",
    sizeBytes: upload.size,
    version: nextVersion,
    versionLabel: String(form.get("versionLabel") || `v${nextVersion}.0`),
    previousVersionId: Number(form.get("previousVersionId")) || null,
    approvalStatus: existing ? "Draft" : user.role === "INTERN" ? "Draft" : String(form.get("status") || "Draft"),
    category: String(form.get("category") || existing?.category || "Other"),
    description: form.has("description") ? String(form.get("description") || "") || null : existing?.description ?? null,
    visibility: user.role === "INTERN" ? "Internal Only" : String(form.get("visibility") || existing?.visibility || "Internal Only"),
    r2Key: key,
    createdAt: new Date(),
    workspaceId: user.workspaceId,
  };
  const [created] = existing ? await db.update(files).set(values).where(eq(files.id, existing.id)).returning() : await db.insert(files).values(values as any).returning();
  await db.insert(fileVersions).values({ workspaceId: user.workspaceId!, fileId: created.id, versionNumber: nextVersion, versionLabel: created.versionLabel, name: upload.name, mimeType: created.mimeType, sizeBytes: created.sizeBytes, r2Key: created.r2Key, createdBy: user.id, createdAt: new Date() });
  const tags = String(form.get("tags") || "").split(/[\s,]+/).map(tag => tag.replace(/^#/, "").trim().toLowerCase()).filter(Boolean);
  for (const tag of [...new Set(tags)]) await db.insert(fileTags).values({ workspaceId: user.workspaceId!, fileId: created.id, tag }).onConflictDoNothing();
  await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: existing ? "file_version_created" : "file_uploaded", entityType: "files", entityId: created.id, clientId: created.clientId, projectId: created.projectId, details: JSON.stringify({ name: upload.name, version: created.versionLabel }), createdAt: new Date() });
  if (created.clientId) {
    const { clients } = await import("@/db/schema");
    await db.update(clients).set({ lastInteractionAt: new Date() }).where(eq(clients.id, created.clientId));
  }
  return Response.json({ ...created, tags }, { status: 201 });
}

export async function PATCH(request: Request) {
  const db = getDb() as any;
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!canMutate(user.role, "files", "PATCH")) return unauthorized(403);
  const id = Number(new URL(request.url).searchParams.get("id"));
  const [metadata] = await db.select().from(files).where(eq(files.id, id));
  if (!metadata) return Response.json({ error: "File not found." }, { status: 404 });
  if (metadata.assetType !== "asset") return Response.json({ error: "Avatar records cannot be managed as media assets." }, { status: 400 });
  if (metadata.workspaceId !== user.workspaceId) return unauthorized(403);
  if (!(await employeeAssetAccess(db, user, metadata))) return unauthorized(403);
  const body = await request.json() as any;
  if (!privileged(user.role) && metadata.uploadedBy !== user.id) return unauthorized(403);
  if (["Approved", "Published", "Archived"].includes(body.approvalStatus) && !privileged(user.role)) return unauthorized(403);
  if (body.action === "restore") {
    const [version] = await db.select().from(fileVersions).where(eq(fileVersions.id, Number(body.versionId)));
    if (!version || version.fileId !== id || version.workspaceId !== user.workspaceId) return Response.json({ error: "Version not found." }, { status: 404 });
    const [restored] = await db.update(files).set({ name: version.name, mimeType: version.mimeType, sizeBytes: version.sizeBytes, r2Key: version.r2Key, version: version.versionNumber, versionLabel: version.versionLabel }).where(eq(files.id, id)).returning();
    await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "file_version_restored", entityType: "files", entityId: id, details: JSON.stringify({ version: version.versionLabel }), createdAt: new Date() });
    return Response.json(restored);
  }
  if (body.action === "comment") {
    const content = String(body.content ?? "").trim();
    if (!content) return Response.json({ error: "Comment cannot be empty." }, { status: 400 });
    const [comment] = await db.insert(fileComments).values({ workspaceId: user.workspaceId!, fileId: id, authorId: user.id, content, createdAt: new Date() }).returning();
    await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "file_commented", entityType: "files", entityId: id, clientId: metadata.clientId, projectId: metadata.projectId, createdAt: new Date() });
    return Response.json(comment, { status: 201 });
  }
  if (body.action === "share") {
    if (!privileged(user.role)) return unauthorized(403);
    const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const tokenHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))).map(byte => byte.toString(16).padStart(2, "0")).join("");
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    await db.update(files).set({ visibility: "Public Share" }).where(eq(files.id, id));
    const [share] = await db.insert(fileShares).values({ workspaceId: user.workspaceId!, fileId: id, tokenHash, createdBy: user.id, expiresAt, createdAt: new Date() }).returning();
    await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "file_share_created", entityType: "files", entityId: id, createdAt: new Date() });
    return Response.json({ ...share, token, url: `${new URL(request.url).origin}/api/file-share?token=${token}` }, { status: 201 });
  }
  if (body.action === "revokeShare") {
    if (!privileged(user.role)) return unauthorized(403);
    const [share] = await db.select().from(fileShares).where(eq(fileShares.id, Number(body.shareId)));
    if (!share || share.fileId !== id || share.workspaceId !== user.workspaceId) return Response.json({ error: "Share not found." }, { status: 404 });
    const [revoked] = await db.update(fileShares).set({ revokedAt: new Date() }).where(eq(fileShares.id, share.id)).returning();
    return Response.json(revoked);
  }
  const approvalStatus = body.approvalStatus ?? metadata.approvalStatus;
  const approval = ["Approved", "Published"].includes(approvalStatus) ? { approvedBy: user.id, approvedAt: new Date() } : { approvedBy: null, approvedAt: null };
  const [updated] = await db.update(files).set({ name: body.name ?? metadata.name, approvalStatus, category: body.category ?? metadata.category, description: body.description ?? metadata.description, assignedTo: body.assignedTo ?? metadata.assignedTo, visibility: body.visibility ?? metadata.visibility, clientId: body.clientId ?? metadata.clientId, projectId: body.projectId ?? metadata.projectId, taskId: body.taskId ?? metadata.taskId, ...approval }).where(eq(files.id, id)).returning();
  if (body.tags) {
    await db.delete(fileTags).where(eq(fileTags.fileId, id));
    for (const tag of [...new Set(String(body.tags).split(/[\s,]+/).map(item => item.replace(/^#/, "").toLowerCase()).filter(Boolean))] as string[]) await db.insert(fileTags).values({ workspaceId: user.workspaceId!, fileId: id, tag });
  }
  if (approvalStatus !== metadata.approvalStatus) await db.insert(fileApprovals).values({ workspaceId: user.workspaceId!, fileId: id, status: approvalStatus, actionBy: user.id, comment: body.comment ?? null, createdAt: new Date() });
  await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: approvalStatus !== metadata.approvalStatus ? "file_approval_changed" : body.name !== metadata.name ? "file_renamed" : "file_moved", entityType: "files", entityId: id, clientId: updated.clientId, projectId: updated.projectId, details: JSON.stringify({ approvalStatus }), createdAt: new Date() });
  return Response.json(updated);
}

export async function DELETE(request: Request) {
  const db = getDb() as any;
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (!canMutate(user.role, "files", "DELETE")) return unauthorized(403);
  const id = Number(new URL(request.url).searchParams.get("id"));
  const [metadata] = await db.select().from(files).where(eq(files.id, id));
  if (!metadata) return Response.json({ error: "File not found." }, { status: 404 });
  if (metadata.assetType !== "asset") return Response.json({ error: "Avatar records cannot be managed as media assets." }, { status: 400 });
  if (metadata.workspaceId !== user.workspaceId) return unauthorized(403);
  if (!privileged(user.role) && metadata.uploadedBy !== user.id) return unauthorized(403);
  const versions = (await db.select().from(fileVersions)).filter((row: any) => row.fileId === id);
  const objectKeys = [...new Set([metadata.r2Key, ...versions.map((row: any) => row.r2Key)])] as string[];
  const bucket = await r2Bucket();
  if (bucket) {
    for (const key of objectKeys) await bucket.delete(key);
  }
  else {
    const { unlink } = await import("node:fs/promises");
    for (const key of objectKeys) await unlink(path.resolve(process.cwd(), "public", key)).catch(() => undefined);
  }
  await db.delete(fileTags).where(eq(fileTags.fileId, id));
  await db.delete(fileApprovals).where(eq(fileApprovals.fileId, id));
  await db.delete(fileComments).where(eq(fileComments.fileId, id));
  await db.delete(fileShares).where(eq(fileShares.fileId, id));
  await db.delete(fileVersions).where(eq(fileVersions.fileId, id));
  await db.delete(files).where(eq(files.id, id));
  await db.insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "file_deleted", entityType: "files", entityId: id, clientId: metadata.clientId, projectId: metadata.projectId, createdAt: new Date() });
  return new Response(null, { status: 204 });
}
