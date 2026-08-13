import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";

/**
 * WorkspaceRepository is the only low-level query surface used by the agency
 * services. Every query is tenant-scoped here so a controller cannot
 * accidentally leak records across workspaces.
 */
export class WorkspaceRepository {
  constructor(private readonly db: any, readonly workspaceId: number) {}

  list(table: any) {
    return this.db.select().from(table).where(eq(table.workspaceId, this.workspaceId));
  }

  find(table: any, id: number) {
    return this.db.select().from(table).where(and(eq(table.id, id), eq(table.workspaceId, this.workspaceId))).limit(1);
  }

  create(table: any, values: Record<string, unknown>) {
    return this.db.insert(table).values({ ...values, workspaceId: this.workspaceId }).returning();
  }

  update(table: any, id: number, values: Record<string, unknown>) {
    return this.db.update(table).set(values).where(and(eq(table.id, id), eq(table.workspaceId, this.workspaceId))).returning();
  }

  remove(table: any, id: number) {
    return this.db.delete(table).where(and(eq(table.id, id), eq(table.workspaceId, this.workspaceId))).returning();
  }

  async log(userId: number, action: string, entityType: string, entityId?: number, details?: unknown, links?: { clientId?: number; projectId?: number }) {
    await this.db.insert(schema.activityLogs).values({
      workspaceId: this.workspaceId,
      userId,
      action,
      entityType,
      entityId,
      clientId: links?.clientId,
      projectId: links?.projectId,
      details: details === undefined ? null : JSON.stringify(details),
      createdAt: new Date(),
    });
  }
}
