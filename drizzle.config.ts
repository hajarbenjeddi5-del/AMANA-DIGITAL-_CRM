import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle",
  schema: "./db/schema.ts",
  dialect: "sqlite",
  // Drizzle Kit operates on the local database. Production migrations are
  // uploaded from the same `drizzle/` directory and applied to Cloudflare D1.
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "./amana.db",
  },
});
