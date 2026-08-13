import type { DrizzleD1Database } from "drizzle-orm/d1";
import { drizzle as d1Drizzle } from "drizzle-orm/d1";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

/**
 * Both adapters expose the same Drizzle schema, so application modules can keep
 * importing `getDb` from this file regardless of where they run.
 */
export type Database =
  | BetterSQLite3Database<typeof schema>
  | DrizzleD1Database<typeof schema>;

type RuntimeBindings = {
  DB?: D1Database;
};

let localDatabase: BetterSQLite3Database<typeof schema> | undefined;
let localDatabaseFactory:
  | (() => BetterSQLite3Database<typeof schema>)
  | undefined;
let workerBindings: RuntimeBindings | undefined;

/**
 * Vinext executes route handlers in a Worker isolate in both preview and
 * production. Regular Node processes (scripts, tests, Drizzle Kit) use SQLite.
 */
function isCloudflareWorker(): boolean {
  const workerUserAgent =
    typeof navigator !== "undefined" &&
    navigator.userAgent === "Cloudflare-Workers";

  return workerUserAgent;
}

/*
 * Only load the adapter for the active runtime. This keeps the native
 * better-sqlite3 binary out of the deployed Worker's execution path while
 * preserving the original synchronous `getDb()` API.
 */
if (isCloudflareWorker()) {
  workerBindings = (await import("cloudflare:workers")).env as RuntimeBindings;
} else {
  const { createLocalDatabase } = await import("./local");
  localDatabaseFactory = createLocalDatabase;
}

/**
 * Return the correct Drizzle database automatically:
 * - deployed Cloudflare Worker -> D1
 * - local Node/Vinext development -> better-sqlite3 (`amana.db`)
 *
 * An optional binding object is accepted for tests and Worker entry points, but
 * existing callers can continue calling `getDb()` without arguments.
 */
export function getDb(
  bindings?: RuntimeBindings,
): Database {
  if (isCloudflareWorker()) {
    const runtimeBindings = bindings ?? workerBindings;

    if (!runtimeBindings?.DB) {
      throw new Error(
        "Cloudflare D1 binding `DB` is unavailable. Keep `.openai/hosting.json` configured with `\"d1\": \"DB\"`.",
      );
    }

    // drizzle-orm itself is runtime-neutral; only the binding is Cloudflare
    // specific.
    const { drizzle } = requireD1Adapter();
    return drizzle(runtimeBindings.DB, { schema });
  }

  if (!localDatabase) {
    if (!localDatabaseFactory) {
      throw new Error("The local SQLite adapter failed to initialize.");
    }
    localDatabase = localDatabaseFactory();
  }

  return localDatabase;
}

function requireD1Adapter() {
  // This static module is pure JavaScript and safe in both build targets.
  // Keeping it behind a helper makes the runtime branch explicit.
  return { drizzle: d1Drizzle };
}
