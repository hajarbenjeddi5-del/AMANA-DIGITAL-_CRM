import { NextResponse, type NextRequest } from "next/server";

/**
 * Browser-route authentication guard. API routes still authenticate and
 * authorize independently; hiding navigation is never treated as security.
 */
export function proxy(request: NextRequest) {
  const authenticated = Boolean(request.cookies.get("amana_session")?.value);
  if (!authenticated) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  // Static browser assets must stay publicly reachable. Redirecting a
  // manifest or service worker to /login makes browsers report misleading
  // CORS and ERR_FAILED errors, especially when a session has expired.
  matcher: ["/((?!login|api|_next|favicon.svg|manifest.webmanifest|firebase-messaging-sw.js|og.png|og-login.png).*)"],
};
