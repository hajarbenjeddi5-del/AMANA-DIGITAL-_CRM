import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { authenticate, hasPermission, unauthorized } from "@/lib/auth";
import { CalendarService } from "@/lib/services/calendar-service";

export const dynamic = "force-dynamic";
const failure = (error: unknown, status = 400) => Response.json({ error: error instanceof Error ? error.message : "Calendar request failed." }, { status });

async function context(request: Request) {
  const db = getDb() as any;
  if (process.env.NODE_ENV !== "production") await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return { response: unauthorized() };
  return { user, service: new CalendarService(db, user) };
}

export async function GET(request: Request) {
  const ctx = await context(request);
  if ("response" in ctx) return ctx.response;
  return Response.json(await ctx.service.list(), {
    headers: { "cache-control": "private, no-store, no-cache, max-age=0, must-revalidate" },
  });
}

export async function POST(request: Request) {
  const ctx = await context(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, "projects:write")) return unauthorized(403);
  try { return Response.json(await ctx.service.create({ ...await request.json(), crmOrigin: new URL(request.url).origin }), { status: 201 }); }
  catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  const ctx = await context(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, "projects:write")) return unauthorized(403);
  const id = Number(new URL(request.url).searchParams.get("id"));
  try { return Response.json(await ctx.service.update(id, await request.json())); }
  catch (error) { return failure(error); }
}

export async function DELETE(request: Request) {
  const ctx = await context(request);
  if ("response" in ctx) return ctx.response;
  if (!hasPermission(ctx.user.role, "projects:write")) return unauthorized(403);
  const id = Number(new URL(request.url).searchParams.get("id"));
  try { await ctx.service.remove(id); return new Response(null, { status: 204 }); }
  catch (error) { return failure(error); }
}
