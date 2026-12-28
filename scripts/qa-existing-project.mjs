import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const repositoryRoot = process.cwd();
const projectRootInput = process.env.ZEVUNIO_QA_PROJECT_ROOT;
if (process.env.ZEVUNIO_QA_EXTERNAL_ROOT !== "1" || !projectRootInput) {
  throw new Error("Set the explicit ZEVUNIO_QA_PROJECT_ROOT and ZEVUNIO_QA_EXTERNAL_ROOT=1 settings.");
}

const projectRoot = resolve(projectRootInput);
const environmentPath = resolve(projectRoot, ".env.local");
if (!existsSync(environmentPath) || (statSync(environmentPath).mode & 0o777) !== 0o600) {
  throw new Error("The external QA environment file must exist with owner-only permissions.");
}

const externalEnvironment = {};
for (const line of readFileSync(environmentPath, "utf8").split(/\r?\n/)) {
  const delimiter = line.indexOf("=");
  if (delimiter < 1 || line.trimStart().startsWith("#")) continue;
  externalEnvironment[line.slice(0, delimiter)] = line.slice(delimiter + 1).replace(/^"|"$/g, "");
}
if (externalEnvironment.ZEVUNIO_QA_PROJECT_ROOT !== projectRoot
  || externalEnvironment.ZEVUNIO_QA_PROJECT_ID !== "ZevunioPhase41QA"
  || externalEnvironment.ZEVUNIO_QA_MODE !== "1") {
  throw new Error("The external QA environment file does not identify the requested disposable project.");
}

Object.assign(process.env, externalEnvironment, {
  ZEVUNIO_QA_PROJECT_ROOT: projectRoot,
  ZEVUNIO_QA_EXTERNAL_ROOT: "1",
  SUPABASE_TELEMETRY_DISABLED: "1",
});
const { QA_REPOSITORY_ROOT, assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
if (QA_REPOSITORY_ROOT !== resolve(repositoryRoot)) throw new Error("The source checkout root changed during QA setup.");
assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env: process.env });

const action = process.argv[2];
let command;
let args;
if (action === "browser") {
  command = "npx";
  args = ["playwright", "test", ...process.argv.slice(3)];
} else if (action === "review-communications") {
  command = process.execPath;
  args = [resolve(repositoryRoot, "scripts/test-review-communications-qa.mjs")];
} else if (action === "prepare-review-retry") {
  command = process.execPath;
  args = [resolve(repositoryRoot, "scripts/prepare-review-retry-qa.mjs")];
} else if (action === "complete-review-retry") {
  command = process.execPath;
  args = [resolve(repositoryRoot, "scripts/complete-review-retry-qa.mjs")];
} else if (action === "review-notification-migration") {
  command = process.execPath;
  args = [resolve(repositoryRoot, "scripts/apply-isolated-review-notification-fix.mjs"), ...process.argv.slice(3)];
} else {
  throw new Error("Allowed operations are browser, review-communications, prepare-review-retry, complete-review-retry, and review-notification-migration. This wrapper never prepares or resets a database.");
}

const result = spawnSync(command, args, { cwd: repositoryRoot, env: process.env, stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
