import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { messages } from "@/db/schema";
import { eq } from "drizzle-orm";
import { authenticate, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  try {
    const db = getDb() as any;
    await ensureSeeded(db);
    const user = await authenticate(request);

    if (!user) return unauthorized();
    if (user.role !== "ADMIN") {
      return Response.json({ error: "Only administrators can clear Team Chat." }, { status: 403 });
    }

    await db.delete(messages).where(eq(messages.messageKind, "group"));
    return Response.json({ success: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Unable to clear Team Chat.", error);
    return Response.json({ error: "Unable to clear Team Chat." }, { status: 500 });
  }
}
