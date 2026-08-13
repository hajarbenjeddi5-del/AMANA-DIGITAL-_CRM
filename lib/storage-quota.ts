import { and, eq, isNull, sql } from "drizzle-orm";
import * as schema from "@/db/schema";

export const WORKSPACE_STORAGE_LIMIT_BYTES = 10 * 1024 ** 3;

async function summed(db: any, table: any, sizeColumn: any, workspaceId: number, extraWhere?: any) {
  try {
    const where = extraWhere
      ? and(eq(table.workspaceId, workspaceId), extraWhere)
      : eq(table.workspaceId, workspaceId);
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${sizeColumn}), 0)` })
      .from(table)
      .where(where);
    return Number(row?.total ?? 0);
  } catch (error) {
    console.warn("[storage] aggregate failed; using zero for this source", error);
    return 0;
  }
}

/**
 * Storage quota intentionally measures persisted binary/object payloads only.
 * The previous implementation loaded and JSON-serialized nearly every CRM row
 * on every request, which could exceed the Cloudflare Workers CPU limit.
 */
export async function workspaceStorageBytes(db: any, workspaceId: number) {
  const [assetBytes, versionBytes, chatBytes] = await Promise.all([
    summed(db, schema.files, schema.files.sizeBytes, workspaceId),
    summed(db, schema.fileVersions, schema.fileVersions.sizeBytes, workspaceId),
    summed(db, schema.messages, schema.messages.attachmentSize, workspaceId, isNull(schema.messages.deletedAt)),
  ]);

  return {
    usedBytes: assetBytes + versionBytes + chatBytes,
    assetBytes: assetBytes + versionBytes,
    chatBytes,
    crmBytes: 0,
    logBytes: 0,
  };
}

export async function hasStorageCapacity(db: any, workspaceId: number, incomingBytes: number) {
  const usage = await workspaceStorageBytes(db, workspaceId);
  return {
    ...usage,
    allowed: usage.usedBytes + incomingBytes <= WORKSPACE_STORAGE_LIMIT_BYTES,
  };
}
