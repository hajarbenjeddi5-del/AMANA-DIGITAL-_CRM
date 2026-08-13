import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { authenticate, unauthorized } from "@/lib/auth";
import { WhatsAppService } from "@/lib/services/whatsapp-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user?.workspaceId) return unauthorized();
  const service = new WhatsAppService(db);
  const settings = await service.getSettings(user.workspaceId);
  const deliveries = user.role === "ADMIN" ? await service.getDiagnostics(user.workspaceId) : [];
  return Response.json({ ...settings, deliveries }, { headers: { "cache-control": "no-store" } });
}

export async function PATCH(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (user.role !== "ADMIN" || !user.workspaceId) return unauthorized(403);
  const body = await request.json() as { enabled?: unknown };
  if (typeof body.enabled !== "boolean") return Response.json({ error: "enabled must be a boolean" }, { status: 400 });
  return Response.json(await new WhatsAppService(db).setEnabled(user.workspaceId, body.enabled, user.id));
}

export async function POST(request: Request) {
  const db = getDb() as any;
  await ensureSeeded(db);
  const user = await authenticate(request);
  if (!user) return unauthorized();
  if (user.role !== "ADMIN" || !user.workspaceId) return unauthorized(403);
  try {
    return Response.json(await new WhatsAppService(db).sendMockTest(user.workspaceId, user.id, user.name));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to run WhatsApp test." }, { status: 400 });
  }
}
