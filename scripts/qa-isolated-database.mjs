import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { QA_CONTAINER, QA_PROJECT_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";
import { aggregatePgTapDiagnostics, emitQaDiagnostic, parseCheckpointResults, parsePgTapResult } from "./qa-diagnostics.mjs";

function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const delimiter = line.indexOf("=");
    if (delimiter < 1 || line.startsWith("#")) continue;
    values[line.slice(0, delimiter)] = line.slice(delimiter + 1).replace(/^"|"$/g, "");
  }
  return values;
}
function outputOf(result) {
  return [result?.stdout, result?.stderr].map((value) => Buffer.isBuffer(value) ? value.toString("utf8") : String(value ?? "")).join("\n");
}
function commandResult(command, args, env, timeout, input) {
  return spawnSync(command, args, { cwd: QA_PROJECT_ROOT, env, encoding: "utf8", stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024, ...(timeout ? { timeout } : {}), ...(input === undefined ? {} : { input }) });
}

const envPath = resolve(QA_PROJECT_ROOT, ".env.local");
if (!existsSync(envPath)) throw new Error("The marker-verified isolated QA environment is not configured.");
const env = { ...process.env, ...readEnvFile(envPath), SUPABASE_TELEMETRY_DISABLED: "1" };
assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, requireServices: true, env });
const action = process.argv[2];

if (action === "lint") {
  const result = commandResult("npx", ["supabase", "db", "lint", "--schema", "public,private", "--fail-on", "error", "--workdir", QA_PROJECT_ROOT, "--output-format", "json"], env);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
}
if (action === "types") {
  const result = commandResult(process.execPath, [resolve(QA_PROJECT_ROOT, "scripts", "generate-database-types.mjs")], env);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
}
if (action === "migration-list") {
  const result = commandResult("npx", ["supabase", "migration", "list", "--workdir", QA_PROJECT_ROOT], env);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
}
if (action !== "test") throw new Error("Allowed isolated database operations are lint, test, types and migration-list.");

// Importer tests are a prerequisite. If they fail, pgTAP is explicitly not run.
const importerStarted = Date.now();
const importer = commandResult("npm", ["run", "db:test:directory"], env, 120_000);
const importerDurationMs = Date.now() - importerStarted;
const importerStatus = importer.status ?? 1;
const importerOutput = outputOf(importer);
const importerDiagnostic = parseCheckpointResults("institution_importer", importerOutput, importerStatus, importer.signal ?? undefined);
emitQaDiagnostic({ ...importerDiagnostic, duration_ms: importerDurationMs, substage: "institution_importer" });
if (importerStatus !== 0 || importer.error) {
  emitQaDiagnostic({ group: "database_pgtap", substage: "not_run", status: "not_run", executedTests: 0, passedTests: 0, failedTests: 0, reason: "importer_failed", failureCategory: "not_run" });
  process.exitCode = importerStatus;
} else {
  const testDirectory = resolve(QA_PROJECT_ROOT, "supabase", "tests", "database");
  const files = readdirSync(testDirectory).filter((name) => /^[A-Za-z0-9_-]+\.sql$/.test(name)).sort();
  const unsafeFiles = files.filter((file) => {
    const source = readFileSync(resolve(testDirectory, file), "utf8");
    return !/^\s*begin\s*;/i.test(source) || !/\brollback\s*;\s*$/i.test(source);
  });
  if (!files.length) {
    emitQaDiagnostic({ group: "database_pgtap", substage: "not_run", status: "not_run", executedTests: 0, failedTests: 0, reason: "command_not_started", failureCategory: "not_run" });
    process.exitCode = 1;
  } else if (unsafeFiles.length) {
    emitQaDiagnostic({ group: "database_pgtap", substage: "not_run", status: "failed", executedTests: 0, failedTests: unsafeFiles.length,
      failedTestIds: ["PGTAP-ROLLBACK-GUARD"], failureCategory: "setup_error", reason: "command_not_started",
      sourceFiles: unsafeFiles.map((file) => "supabase/tests/database/" + file),
      failures: unsafeFiles.map((file) => ({ id: "PGTAP-ROLLBACK-GUARD", source: "supabase/tests/database/" + file, category: "setup_error" })) });
    process.exitCode = 1;
  } else {
    const plannedAssertions = files.reduce((sum, file) => {
      const source = readFileSync(resolve(testDirectory, file), "utf8");
      return sum + Number(source.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0);
    }, 0);
    if (files.length !== 14 || plannedAssertions !== 767) {
      emitQaDiagnostic({ group: "database_pgtap", substage: "inventory", status: "failed", name: "pgTAP inventory",
        discoveredTests: 767, executedTests: 0, passedTests: 0, failedTests: 1, notStartedTests: 767,
        failedTestIds: ["PGTAP-INVENTORY"], failureCategory: "setup_error" });
      process.exitCode = 1;
    } else {
      let failed = false;
      const diagnosticRecords = [];
      for (const file of files) {
        const relativeFile = "supabase/tests/database/" + file;
        const sqlSource = readFileSync(resolve(testDirectory, file), "utf8");
        const pgtapStarted = Date.now();
        // The isolated-project guard above verifies the marker, service ports, project identity,
        // and exact database container before this rollback-only SQL is streamed to psql.
        const result = commandResult("docker", ["exec", "-i", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1", "--set=VERBOSITY=verbose", "--no-password", "--username=postgres", "--dbname=postgres"], env, 600_000, sqlSource);
        const pgtapDurationMs = Date.now() - pgtapStarted;
        const status = result.status ?? 1;
        const diagnostic = parsePgTapResult({
          sourceFile: relativeFile,
          sqlSource,
          output: outputOf(result) + (result.error?.code ? "\n" + String(result.error.code) : ""),
          exitCode: status,
          signal: result.signal ?? undefined,
          processErrorCode: result.error?.code,
        });
        emitQaDiagnostic({ ...diagnostic, duration_ms: pgtapDurationMs });
        diagnosticRecords.push({ diagnostic, processStatus: status, processError: Boolean(result.error) });
        if (status !== 0 || result.error || diagnostic.status !== "passed") failed = true;
      }
      // A clean process exit is insufficient. The complete expected TAP inventory
      // must have emitted and passed every assertion exactly once.
      const aggregate = aggregatePgTapDiagnostics(diagnosticRecords, 14, 767);
      if (aggregate.status !== "passed") failed = true;
      if (failed) process.exitCode = 1;
    }
  }
}
