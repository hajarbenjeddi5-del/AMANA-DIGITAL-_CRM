import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";

export async function PATCH(request: Request) {
  const current = await authenticate(request);
  if (!current) return unauthorized();
  const body = await request.json() as Record<string, unknown>;
  const values = {
    name: String(body.name ?? current.name).trim(),
    username: String(body.username ?? current.username ?? "").trim().toLowerCase(),
    phone: String(body.phone ?? current.phone ?? "").trim() || null,
    avatarUrl: String(body.avatarUrl ?? current.avatarUrl ?? "").trim() || null,
  };
  if (!values.name || !values.username) return Response.json({ error: "Full name and username are required." }, { status: 400 });
  const db = getDb() as any;
  const [updated] = await db.update(users).set(values).where(eq(users.id, current.id)).returning();
  const { passwordHash: _, ...safeUser } = updated;
  return Response.json(safeUser);
}
