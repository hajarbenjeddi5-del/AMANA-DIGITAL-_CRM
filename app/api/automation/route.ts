import { getDb } from "@/db";
import { authenticate, hasPermission, unauthorized } from "@/lib/auth";
import { AgencyService } from "@/lib/services/agency-service";

export async function POST(request: Request) {
  const user = await authenticate(request);
  if (!user || !hasPermission(user.role, "projects:write")) return unauthorized(user ? 403 : 401);
  return Response.json(await new AgencyService(getDb() as any, user).runAutomations());
}
