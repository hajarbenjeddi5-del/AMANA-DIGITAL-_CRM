import { rm } from "node:fs/promises";

if (!process.argv.includes("--confirm")) {
  console.error("Refusing to delete local CRM data without --confirm.");
  console.error("If you really want a fresh local database, run:");
  console.error("  npm run db:reset:local -- --confirm");
  process.exit(1);
}

console.warn("WARNING: deleting .wrangler removes the local D1 database AND local R2 files (including avatars/uploads).");
await rm(".wrangler", { recursive: true, force: true });
console.log("Local D1/R2 state deleted. Run npm run dev to create a fresh database.");
