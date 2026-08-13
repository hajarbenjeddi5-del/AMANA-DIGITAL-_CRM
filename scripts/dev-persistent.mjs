import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

const projectRoot = process.cwd();
const stateRoot = path.resolve(projectRoot, ".wrangler");
const registryPath = path.resolve(stateRoot, "registry");
const logPath = path.resolve(stateRoot, "wrangler.log");

await mkdir(registryPath, { recursive: true });

const env = {
  ...process.env,
  WRANGLER_WRITE_LOGS: process.env.WRANGLER_WRITE_LOGS ?? "false",
  WRANGLER_LOG_PATH: process.env.WRANGLER_LOG_PATH ?? logPath,
  MINIFLARE_REGISTRY_PATH: process.env.MINIFLARE_REGISTRY_PATH ?? registryPath,
};

console.log("[Amana CRM] Persistent local development mode");
console.log(`[Amana CRM] D1/R2 local state is kept under: ${stateRoot}`);
console.log("[Amana CRM] Do not delete .wrangler unless you intentionally want to reset local data.");

const viteBin = path.resolve(projectRoot, "node_modules", "vite", "bin", "vite.js");
const child = spawn(process.execPath, [viteBin], {
  cwd: projectRoot,
  env,
  stdio: "inherit",
});

child.on("exit", code => process.exit(code ?? 0));
child.on("error", error => {
  console.error("[Amana CRM] Unable to start Vite:", error);
  process.exit(1);
});
