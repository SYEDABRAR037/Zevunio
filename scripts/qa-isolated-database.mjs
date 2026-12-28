import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QA_PROJECT_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const delimiter = line.indexOf("=");
    if (delimiter < 1 || line.startsWith("#")) continue;
    values[line.slice(0, delimiter)] = line.slice(delimiter + 1).replace(/^"|"$/g, "");
  }
  return values;
}

const envPath = resolve(QA_PROJECT_ROOT, ".env.local");
if (!existsSync(envPath)) throw new Error("The marker-verified isolated QA environment is not configured.");
const env = { ...process.env, ...readEnvFile(envPath), SUPABASE_TELEMETRY_DISABLED: "1" };
assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, requireServices: true, env });

const action = process.argv[2];
let command;
let args;
switch (action) {
  case "lint":
    command = "npx";
    args = ["supabase", "db", "lint", "--schema", "public,private", "--fail-on", "error", "--workdir", QA_PROJECT_ROOT];
    break;
  case "test": {
    const directory = spawnSync("npm", ["run", "db:test:directory"], { cwd: QA_PROJECT_ROOT, env, stdio: "inherit" });
    if (directory.error || directory.status !== 0) process.exit(directory.status ?? 1);
    command = "npx";
    args = ["supabase", "test", "db", "--workdir", QA_PROJECT_ROOT];
    break;
  }
  case "types":
    command = process.execPath;
    args = [resolve(QA_PROJECT_ROOT, "scripts", "generate-database-types.mjs")];
    break;
  case "migration-list":
    command = "npx";
    args = ["supabase", "migration", "list", "--workdir", QA_PROJECT_ROOT];
    break;
  default:
    throw new Error("Allowed isolated database operations are lint, test, types and migration-list.");
}

const result = spawnSync(command, args, { cwd: QA_PROJECT_ROOT, env, stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
