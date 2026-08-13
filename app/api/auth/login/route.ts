import { and, eq, gte, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { activityLogs, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  cookieToken,
  createSession,
  deleteSession,
  sessionCookieHeader,
} from "@/lib/auth";

const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const MAX_EMAIL_FAILED_ATTEMPTS = 8;
const MAX_IP_FAILED_ATTEMPTS = 30;

function requestIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim() ??
    "unknown"
  );
}


export async function POST(request: Request) {
  try {
    const db = getDb() as any;

    let body: {
      email?: unknown;
      password?: unknown;
      remember?: boolean;
    };

    try {
      body = await request.json();
    } catch {
      return Response.json(
        {
          error: "Invalid login request.",
        },
        {
          status: 400,
          headers: {
            "cache-control": "no-store",
          },
        },
      );
    }

    const normalizedEmail = String(body.email ?? "")
      .trim()
      .toLowerCase();

    const normalizedPassword = String(
      body.password ?? "",
    );

    const remember = Boolean(body.remember);

    if (!normalizedEmail || !normalizedPassword) {
      return Response.json(
        {
          error: "Email and password are required.",
        },
        {
          status: 400,
          headers: {
            "cache-control": "no-store",
          },
        },
      );
    }

    const ipAddress = requestIp(request);
    const windowStart = new Date(
      Date.now() - RATE_LIMIT_WINDOW_MS,
    );

    let emailFailures = 0;
    let ipFailures = 0;

    try {
      const recentFailures = await db
        .select({
          details: activityLogs.details,
        })
        .from(activityLogs)
        .where(
          and(
            eq(activityLogs.action, "failed_login"),
            gte(activityLogs.createdAt, windowStart),
          ),
        );

      for (const entry of recentFailures as Array<{ details: string | null }>) {
        try {
          const details = JSON.parse(entry.details ?? "{}");
          if (details.email === normalizedEmail) emailFailures += 1;
          if (ipAddress !== "unknown" && details.ipAddress === ipAddress) ipFailures += 1;
        } catch {
          // Ignore malformed audit rows.
        }
      }
    } catch (error) {
      console.warn(
        "Unable to check failed login attempts; continuing.",
        error,
      );
    }

    let [user] = await db
      .select()
      .from(users)
      .where(
        sql`lower(trim(${users.email})) = ${normalizedEmail}`,
      )
      .limit(1);

    const passwordCheck = user && !user.disabled
      ? await verifyPassword(normalizedPassword, user.passwordHash)
      : { valid: false, needsUpgrade: false, legacy: false };
    const passwordValid = Boolean(user && !user.disabled && passwordCheck.valid);

    if (!passwordValid) {
      if (emailFailures >= MAX_EMAIL_FAILED_ATTEMPTS || ipFailures >= MAX_IP_FAILED_ATTEMPTS) {
        return Response.json(
          {
            error: "Too many failed login attempts. Please wait 5 minutes and try again.",
          },
          {
            status: 429,
            headers: {
              "retry-after": String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)),
              "cache-control": "no-store",
            },
          },
        );
      }

      try {
        await db.insert(activityLogs).values({
          workspaceId: user?.workspaceId ?? null,
          userId: user?.id ?? null,
          action: "failed_login",
          entityType: "authentication",
          details: JSON.stringify({
            email: normalizedEmail,
            ipAddress,
          }),
          createdAt: new Date(),
        });
      } catch (error) {
        console.warn(
          "Unable to record failed login attempt.",
          error,
        );
      }

      return Response.json(
        {
          error: "Invalid email or password.",
        },
        {
          status: 401,
          headers: {
            "cache-control": "no-store",
          },
        },
      );
    }

    // Upgrade a legacy bcrypt seed credential after the first successful
    // Worker-friendly login. Future logins stay entirely on Web Crypto.
    if (passwordCheck.needsUpgrade) {
      try {
        const upgradedHash = await hashPassword(normalizedPassword);
        await db.update(users).set({ passwordHash: upgradedHash }).where(eq(users.id, user.id));
        user = { ...user, passwordHash: upgradedHash };
      } catch (error) {
        console.warn("Unable to upgrade legacy password hash; continuing with the authenticated session.", error);
      }
    }

    await deleteSession(
      cookieToken(request.headers.get("cookie")),
    );

    const session = await createSession(
      user.id,
      remember,
    );

    try {
      await db
        .update(users)
        .set({
          lastLogin: new Date(),
          lastActivity: new Date(),
        })
        .where(eq(users.id, user.id));
    } catch (error) {
      console.warn(
        "Unable to update login timestamps; continuing.",
        error,
      );
    }

    try {
      await db.insert(activityLogs).values({
        workspaceId: user.workspaceId,
        userId: user.id,
        action: "login",
        entityType: "authentication",
        details: JSON.stringify({
          email: normalizedEmail,
          ipAddress,
        }),
        createdAt: new Date(),
      });
    } catch (error) {
      console.warn(
        "Unable to record login activity.",
        error,
      );
    }

    return Response.json(
      {
        id: user.id,
        name: user.name,
        role: user.role,
        mustChangePassword: Boolean(user.mustChangePassword),
      },
      {
        status: 200,
        headers: {
          "set-cookie": sessionCookieHeader(
            request,
            session.token,
            session.expiresAt,
          ),
          "cache-control":
            "private, no-store, no-cache, max-age=0, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error(
      "Authentication service failure",
      error,
    );

    return Response.json(
      {
        error:
          "The authentication service is temporarily unavailable. Please try again.",
      },
      {
        status: 503,
        headers: {
          "cache-control": "no-store",
        },
      },
    );
  }
}