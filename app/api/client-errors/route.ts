export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const payload = await request.json().catch(() => ({})) as { message?: string; stack?: string; digest?: string; hash?: string };
  console.error("[client-runtime]", {
    message: String(payload.message ?? "Unknown client error").slice(0, 500),
    stack: String(payload.stack ?? "").slice(0, 2_000),
    digest: String(payload.digest ?? "").slice(0, 100),
    hash: String(payload.hash ?? "").slice(0, 100),
  });
  return Response.json({ received: true });
}
