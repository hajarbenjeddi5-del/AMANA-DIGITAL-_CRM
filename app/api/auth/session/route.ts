import { authenticate, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticate(request);
  return user
    ? Response.json(user, { headers: { "cache-control": "private, no-store, no-cache, max-age=0, must-revalidate", vary: "Cookie" } })
    : unauthorized();
}
