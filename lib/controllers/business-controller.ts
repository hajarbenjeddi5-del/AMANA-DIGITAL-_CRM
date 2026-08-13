import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import * as schema from "@/db/schema";
import { AgencyService } from "@/lib/services/agency-service";
import { authenticate, hasPermission, isEmployeeRole, type Permission, unauthorized } from "@/lib/auth";

const resources = {
  leads: { table: schema.leads, read: "clients:read", write: "clients:write" },
  proposals: { table: schema.proposals, read: "clients:read", write: "clients:write" },
  invoices: { table: schema.invoices, read: "finance:read", write: "finance:write" },
  payments: { table: schema.payments, read: "finance:read", write: "finance:write" },
  meetings: { table: schema.meetings, read: "clients:read", write: "clients:write" },
  milestones: { table: schema.milestones, read: "projects:read", write: "projects:write" },
  projectDependencies: { table: schema.projectDependencies, read: "projects:read", write: "projects:write" },
  taskDependencies: { table: schema.taskDependencies, read: "tasks:read", write: "tasks:write" },
  comments: { table: schema.projectComments, read: "projects:read", write: "tasks:write" },
} as const;

type BusinessResource = keyof typeof resources;

const error = (message: string, status = 400) => Response.json({ error: message }, { status });

async function requestContext(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user?.workspaceId) return { response: unauthorized() };
  const resource = new URL(request.url).searchParams.get("resource") as BusinessResource;
  if (!(resource in resources)) return { response: error("Unknown business resource.") };
  // High-level agency records (including task dependencies and project
  // comments) are centrally controlled. Employee progress travels through
  // their assigned task status endpoint, which performs row ownership checks.
  if (isEmployeeRole(user.role)) return { response: unauthorized(403) };
  return { db, user, resource, service: new AgencyService(db, user) };
}

export async function listBusinessRecords(request: Request) {
  const ctx = await requestContext(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, resources[ctx.resource].read as Permission)) return unauthorized(403);
  const rows = await ctx.service.repo.list(resources[ctx.resource].table);
  if (ctx.user.role === "CLIENT") {
    if (ctx.resource === "meetings") return Response.json(rows.filter((row: any) => row.clientId === ctx.user.clientId));
    return unauthorized(403);
  }
  return Response.json(rows);
}

export async function createBusinessRecord(request: Request) {
  const ctx = await requestContext(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, resources[ctx.resource].write as Permission)) return unauthorized(403);
  const body = await request.json() as Record<string, any>;
  if (ctx.resource === "payments") {
    const [invoice] = await ctx.service.repo.find(schema.invoices, Number(body.invoiceId));
    if (!invoice) return error("Invoice not found.", 404);
    body.recordedBy = ctx.user.id;
    body.receivedAt = body.receivedAt ? new Date(body.receivedAt) : new Date();
  }
  if (ctx.resource === "invoices") {
    body.createdAt = new Date();
    body.invoiceNumber ||= `INV-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  }
  if (ctx.resource === "leads" || ctx.resource === "proposals" || ctx.resource === "meetings") body.createdAt = new Date();
  if (ctx.resource === "proposals") body.createdBy = ctx.user.id;
  if (ctx.resource === "comments") {
    body.authorId = ctx.user.id;
    body.createdAt = new Date();
  }
  if (ctx.resource === "meetings") {
    body.organizerId = ctx.user.id;
    body.startsAt = new Date(body.startsAt);
    body.endsAt = new Date(body.endsAt);
  }
  const [created] = await ctx.service.repo.create(resources[ctx.resource].table, body);
  await ctx.service.repo.log(ctx.user.id, "created", ctx.resource, created.id, body, { clientId: body.clientId, projectId: body.projectId });
  if (ctx.resource === "meetings" && body.clientId) await ctx.service.repo.update(schema.clients, Number(body.clientId), { lastInteractionAt: new Date() });
  if (ctx.resource === "payments") {
    const payments = await ctx.service.repo.list(schema.payments);
    const [invoice] = await ctx.service.repo.find(schema.invoices, Number(body.invoiceId));
    const total = payments.filter((row: any) => row.invoiceId === body.invoiceId).reduce((sum: number, row: any) => sum + row.amount, 0);
    if (invoice && total >= invoice.amount) {
      await ctx.service.repo.update(schema.invoices, invoice.id, { status: "Paid", paidAt: new Date() });
      await ctx.service.repo.log(ctx.user.id, "invoice_paid", "invoices", invoice.id, { amount: invoice.amount }, { clientId: invoice.clientId, projectId: invoice.projectId });
    }
    await ctx.service.repo.log(ctx.user.id, "payment_received", "clients", invoice?.clientId, { amount: body.amount }, { clientId: invoice?.clientId, projectId: invoice?.projectId });
  }
  if (ctx.resource === "comments") {
    const [project] = await ctx.service.repo.find(schema.projects, Number(body.projectId));
    if (project?.assignedTo && project.assignedTo !== ctx.user.id) await ctx.db.insert(schema.notifications).values({ userId: project.assignedTo, type: "New Comment", message: `A new comment was added to ${project.name}.`, read: false, createdAt: new Date() });
  }
  return Response.json(created, { status: 201 });
}

export async function updateBusinessRecord(request: Request) {
  const ctx = await requestContext(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, resources[ctx.resource].write as Permission)) return unauthorized(403);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return error("A numeric id is required.");
  const [existing] = await ctx.service.repo.find(resources[ctx.resource].table, id);
  if (!existing) return error("Record not found.", 404);
  const body = await request.json() as Record<string, any>;
  const [updated] = await ctx.service.repo.update(resources[ctx.resource].table, id, body);
  await ctx.service.repo.log(ctx.user.id, "updated", ctx.resource, id, { before: existing, after: updated }, { clientId: updated.clientId, projectId: updated.projectId });
  if (ctx.resource === "milestones") {
    if (body.status === "Completed" && existing.status !== "Completed") {
      await ctx.service.repo.log(ctx.user.id, "milestone_completed", "milestones", id, { name: updated.name }, { projectId: updated.projectId });
    }
    await ctx.service.recalculateProject(updated.projectId);
  }
  return Response.json(updated);
}

export async function deleteBusinessRecord(request: Request) {
  const ctx = await requestContext(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, resources[ctx.resource].write as Permission)) return unauthorized(403);
  const id = Number(new URL(request.url).searchParams.get("id"));
  const [existing] = await ctx.service.repo.find(resources[ctx.resource].table, id);
  if (!existing) return error("Record not found.", 404);
  await ctx.service.repo.remove(resources[ctx.resource].table, id);
  await ctx.service.repo.log(ctx.user.id, "deleted", ctx.resource, id, existing, { clientId: existing.clientId, projectId: existing.projectId });
  return new Response(null, { status: 204 });
}
