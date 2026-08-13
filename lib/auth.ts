import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSeeded } from "@/db/seed";
import { sessions, users } from "@/db/schema";

export type Role =
  | "ADMIN"
  | "SUPERVISOR"
  | "PROJECT_MANAGER"
  | "CONTENT_MANAGER"
  | "DESIGNER"
  | "INTERN"
  | "EMPLOYEE"
  | "CLIENT";

export type Permission =
  | "dashboard:read"
  | "clients:read"
  | "clients:write"
  | "projects:read"
  | "projects:write"
  | "tasks:read"
  | "tasks:write"
  | "staff:read"
  | "staff:write"
  | "media:read"
  | "media:write"
  | "finance:read"
  | "finance:write"
  | "activity:read"
  | "permissions:write";

const rolePermissions: Record<
  Role,
  readonly Permission[]
> = {
  ADMIN: [
    "dashboard:read",
    "clients:read",
    "clients:write",
    "projects:read",
    "projects:write",
    "tasks:read",
    "tasks:write",
    "staff:read",
    "staff:write",
    "media:read",
    "media:write",
    "finance:read",
    "finance:write",
    "activity:read",
    "permissions:write",
  ],

  SUPERVISOR: [
    "dashboard:read",
    "clients:read",
    "clients:write",
    "projects:read",
    "projects:write",
    "tasks:read",
    "tasks:write",
    "staff:read",
    "media:read",
    "media:write",
    "finance:read",
    "activity:read",
  ],

  PROJECT_MANAGER: [
    "dashboard:read",
    "clients:read",
    "clients:write",
    "projects:read",
    "projects:write",
    "tasks:read",
    "tasks:write",
    "staff:read",
    "media:read",
    "media:write",
    "finance:read",
    "activity:read",
  ],

  CONTENT_MANAGER: [
    "dashboard:read",
    "projects:read",
    "tasks:read",
    "tasks:write",
    "media:read",
    "media:write",
  ],

  DESIGNER: [
    "dashboard:read",
    "projects:read",
    "tasks:read",
    "tasks:write",
    "media:read",
    "media:write",
  ],

  INTERN: [
    "dashboard:read",
    "projects:read",
    "tasks:read",
    "tasks:write",
    "media:read",
    "media:write",
  ],

  EMPLOYEE: [
    "dashboard:read",
    "projects:read",
    "tasks:read",
    "tasks:write",
    "media:read",
    "media:write",
  ],

  CLIENT: [
    "dashboard:read",
    "clients:read",
    "projects:read",
    "media:read",
  ],
};

export type AuthUser = {
  id: number;
  name: string;
  username: string | null;
  email: string;
  phone: string | null;
  department: string | null;
  avatarUrl: string | null;
  lastLogin: Date | null;
  lastActivity: Date | null;
  joinedAt: Date | null;
  role: Role;
  workspaceId: number | null;
  clientId: number | null;
};

export const SESSION_COOKIE = "amana_session";

export function hasPermission(
  role: Role,
  permission: Permission,
) {
  return (
    rolePermissions[role]?.includes(permission) ?? false
  );
}

export function isManagementRole(role: Role) {
  return role === "ADMIN" || role === "SUPERVISOR" || role === "PROJECT_MANAGER";
}

export function canManageStaff(role: Role) {
  return role === "ADMIN";
}

// Task assignment is a privileged operation. Admins and project managers
// (Amine/Meryem in the current agency setup) may assign work to anyone;
// all other internal users are restricted to personal/self-assigned tasks.
export function canAssignTasksToOthers(role: Role) {
  return isManagementRole(role);
}

export function canViewAllProjects(
  user: Pick<
    AuthUser,
    "role" | "name" | "username" | "email"
  >,
) {
  const identity =
    `${user.name} ${user.username ?? ""} ${user.email}`.toLowerCase();

  return (
    isManagementRole(user.role) ||
    user.role === "CONTENT_MANAGER" ||
    /(^|\s)sahar(\s|@|$)/.test(identity)
  );
}

export function isEmployeeRole(role: Role) {
  return [
    "EMPLOYEE",
    "CONTENT_MANAGER",
    "DESIGNER",
    "INTERN",
  ].includes(role);
}

export function isSecureRequest(request: Request) {
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  return forwardedProtocol
    ? forwardedProtocol === "https"
    : new URL(request.url).protocol === "https:";
}

export function sessionCookieHeader(
  request: Request,
  token: string,
  expiresAt: Date,
) {
  const maxAge = Math.max(
    0,
    Math.floor(
      (expiresAt.getTime() - Date.now()) / 1000,
    ),
  );

  return (
    `${SESSION_COOKIE}=${token}; ` +
    `Path=/; ` +
    `HttpOnly; ` +
    `SameSite=Lax; ` +
    `Max-Age=${maxAge}; ` +
    `Expires=${expiresAt.toUTCString()}` +
    `${isSecureRequest(request) ? "; Secure" : ""}; ` +
    `Priority=High`
  );
}

export function clearSessionCookieHeader(
  request: Request,
) {
  return (
    `${SESSION_COOKIE}=; ` +
    `Path=/; ` +
    `HttpOnly; ` +
    `SameSite=Lax; ` +
    `Max-Age=0; ` +
    `Expires=Thu, 01 Jan 1970 00:00:00 GMT` +
    `${isSecureRequest(request) ? "; Secure" : ""}; ` +
    `Priority=High`
  );
}

async function tokenHash(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );

  return Array.from(new Uint8Array(digest))
    .map(byte =>
      byte.toString(16).padStart(2, "0"),
    )
    .join("");
}

export async function createSession(
  userId: number,
  remember: boolean,
) {
  const db = getDb() as any;

  // Make sure the sessions table exists before insertion.
  if (process.env.NODE_ENV !== "production") await ensureSeeded(db);

  const token =
    `${crypto.randomUUID()}${crypto.randomUUID()}`;

  const expiresAt = new Date(
    Date.now() +
      (remember ? 30 : 1) *
        24 *
        60 *
        60 *
        1000,
  );

  await db.insert(sessions).values({
    userId,
    tokenHash: await tokenHash(token),
    expiresAt,
    createdAt: new Date(),
  });

  return {
    token,
    expiresAt,
  };
}

export async function deleteSession(token?: string) {
  if (!token) return;

  const db = getDb() as any;

  try {
    if (process.env.NODE_ENV !== "production") await ensureSeeded(db);

    await db
      .delete(sessions)
      .where(
        eq(
          sessions.tokenHash,
          await tokenHash(token),
        ),
      );
  } catch (error) {
    console.warn(
      "Unable to delete stale session; continuing.",
      error,
    );
  }
}

export async function getUserFromToken(
  token?: string,
): Promise<AuthUser | null> {
  if (!token) return null;

  const db = getDb() as any;

  try {
    // Ensure the database exists before the session query.
    if (process.env.NODE_ENV !== "production") await ensureSeeded(db);

    const [session] = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(
            sessions.tokenHash,
            await tokenHash(token),
          ),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!session) {
      return null;
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    if (!user || user.disabled) {
      return null;
    }

    try {
      await db
        .update(users)
        .set({
          lastActivity: new Date(),
        })
        .where(eq(users.id, user.id));
    } catch (error) {
      console.warn(
        "Unable to update last activity; continuing.",
        error,
      );
    }

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      phone: user.phone,
      department: user.department,
      avatarUrl: user.avatarUrl,
      lastLogin: user.lastLogin,
      lastActivity: new Date(),
      joinedAt: user.joinedAt,
      role: user.role as Role,
      workspaceId: user.workspaceId,
      clientId: user.clientId,
    };
  } catch (error) {
    console.warn(
      "Session lookup unavailable; treating request as signed out.",
      error,
    );

    return null;
  }
}

export function cookieToken(
  cookieHeader: string | null,
) {
  return cookieHeader
    ?.split(";")
    .map(item => item.trim())
    .find(item =>
      item.startsWith(`${SESSION_COOKIE}=`),
    )
    ?.slice(SESSION_COOKIE.length + 1);
}

export async function authenticate(request: Request) {
  return getUserFromToken(
    cookieToken(request.headers.get("cookie")),
  );
}

export function canMutate(
  role: Role,
  resource: string,
  method: string,
) {
  if (role === "ADMIN") {
    return true;
  }

  if (role === "SUPERVISOR" || role === "PROJECT_MANAGER") {
    return (
      (resource === "clients" &&
        ["POST", "PATCH"].includes(method)) ||
      (resource === "projects" &&
        ["POST", "PATCH"].includes(method)) ||
      (resource === "tasks" &&
        ["POST", "PATCH", "DELETE"].includes(method)) ||
      (resource === "files" &&
        ["POST", "PATCH"].includes(method)) ||
      (resource === "notifications" &&
        method === "PATCH")
    );
  }

  if (isEmployeeRole(role)) {
    return (
      (resource === "tasks" &&
        ["POST", "PATCH", "DELETE"].includes(method)) ||
      (resource === "projects" &&
        method === "PATCH") ||
      (resource === "files" &&
        ["POST", "PATCH"].includes(method)) ||
      (resource === "notifications" &&
        method === "PATCH")
    );
  }

  return false;
}

export function unauthorized(status = 401) {
  return Response.json(
    {
      error:
        status === 401
          ? "Authentication required."
          : "Permission denied.",
    },
    {
      status,
    },
  );
}