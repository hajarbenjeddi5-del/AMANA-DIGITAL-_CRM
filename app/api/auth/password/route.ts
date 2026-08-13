import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { authenticate, unauthorized } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";

export async function POST(request: Request) {
  const authUser = await authenticate(request);
  if (!authUser) return unauthorized();
  const { currentPassword, newPassword } = await request.json() as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!currentPassword || !newPassword || newPassword.length < 10) {
    return Response.json({ error: "The new password must contain at least 10 characters." }, { status: 400 });
  }
  const db = getDb() as any;
  const [user] = await db.select().from(users).where(eq(users.id, authUser.id));
  const passwordCheck = await verifyPassword(currentPassword, user?.passwordHash);
  if (!user?.passwordHash || !passwordCheck.valid) {
    return Response.json({ error: "The current password is incorrect." }, { status: 400 });
  }
  await db.update(users).set({ passwordHash: await hashPassword(newPassword), mustChangePassword: false }).where(eq(users.id, authUser.id));
  return Response.json({ ok: true });
}
