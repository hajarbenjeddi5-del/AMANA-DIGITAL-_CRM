import { getDb } from "@/db";
import { activityLogs } from "@/db/schema";
import { clearSessionCookieHeader, cookieToken, deleteSession, getUserFromToken } from "@/lib/auth";

export async function GET(request: Request) {
  const token = cookieToken(request.headers.get("cookie"));
  const user = await getUserFromToken(token);
  if (user) await (getDb() as any).insert(activityLogs).values({ workspaceId: user.workspaceId, userId: user.id, action: "logout", entityType: "authentication", createdAt: new Date() });
  await deleteSession(token);
  return new Response(null, {
    status: 302,
    headers: {
      location: "/login",
      "set-cookie": clearSessionCookieHeader(request),
      "cache-control": "private, no-store",
    },
  });
}
