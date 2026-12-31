import { chmodSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const generatedTypesPath = fileURLToPath(new URL("../src/types/database.types.ts", import.meta.url));
const temporaryPath = `${generatedTypesPath}.tmp-${process.pid}`;
const result = spawnSync(
  "supabase",
  ["gen", "types", "typescript", "--local", "--schema", "public"],
  {
    encoding: "utf8",
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "true" },
    maxBuffer: 32 * 1024 * 1024,
  },
);

if (result.error || result.status !== 0) {
  const detail = result.stderr?.trim().slice(-4_000) || result.error?.message || "Supabase type generation failed";
  process.stderr.write(`${detail}\n`);
  process.exit(1);
}

if (!result.stdout.includes("export type Database") || result.stdout.length < 1_000) {
  process.stderr.write("Supabase returned an empty or unexpected local database type definition. The existing file was preserved.\n");
  process.exit(1);
}

try {
  writeFileSync(temporaryPath, result.stdout, { flag: "wx", mode: 0o600 });
  chmodSync(temporaryPath, 0o644);
  renameSync(temporaryPath, generatedTypesPath);
} catch (error) {
  try {
    unlinkSync(temporaryPath);
  } catch {}
  process.stderr.write(`${error instanceof Error ? error.message : "Unable to write generated types"}\n`);
  process.exit(1);
}

await import("./normalize-database-types.mjs");
process.stdout.write("Generated TypeScript database types from the local Supabase database.\n");
