import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

const DATABASE_FILENAME = "amana.db";

/**
 * Open the project-local SQLite database and apply every committed migration.
 * better-sqlite3 creates the file automatically when it does not exist.
 */
export function createLocalDatabase() {
  const databasePath = path.resolve(process.cwd(), DATABASE_FILENAME);
  const sqlite = new Database(databasePath);

  // Foreign-key enforcement is connection-specific in SQLite.
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("journal_mode = WAL");

  const db = drizzle(sqlite, { schema });
  migrate(db, {
    migrationsFolder: path.resolve(process.cwd(), "drizzle"),
  });

  return db;
}
