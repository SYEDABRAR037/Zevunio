import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  QA_CONTAINER,
  QA_PORTS,
  QA_PROFILE,
  QA_PROFILE_NAME,
  QA_PROJECT_ROOT,
  QA_PROJECT_ID,
  assertIsolatedQaEnvironment,
  assertDefaultLoopbackBindingEvidence,
  assertLoopbackProbeEvidence,
  normalizeDarwinListenerEvidence,
  parseDarwinDefaultRouteIPv4,
  assertPublicDataOnlyQaRunner,
  shouldExcludePermissionReviewDataset,
} from "./qa-isolated-env.mjs";
import { parseCheckpointResults, parseNodeTestSummary, parseSafeFailure, parseStructuredDiagnostics, reconcilePlaywrightProcessResult, renderQaSummary, safeDatabaseLintDiagnostics, safeRecoveryFailureStage, safeRecoveryDatabaseReason, safeRecoveryDatabaseDetail, safeNpmAuditDiagnostic, sanitizePlaywrightReport, summarizeQaChecks } from "./qa-diagnostics.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = QA_PROJECT_ROOT;
const qaRoot = resolve(projectRoot, "..");
const markerPath = join(qaRoot, ".zevunio-disposable.json");
const publicDataOnly = process.env.ZEVUNIO_QA_PUBLIC_DATA_ONLY === "1";
let captureChildOutput = false;

function maskGithubValue(value) {
  if (process.env.GITHUB_ACTIONS !== "true" || typeof value !== "string" || value.length < 8 || /[\r\n]/.test(value)) return;
  process.stdout.write("::add-mask::" + value + String.fromCharCode(10));
}

function maskSyntheticCredentialPasswords() {
  const credentialsPath = join(projectRoot, ".local-test-credentials.json");
  if (!existsSync(credentialsPath)) return;
  const credentials = JSON.parse(readFileSync(credentialsPath, "utf8"));
  for (const credential of Object.values(credentials)) {
    if (credential && typeof credential === "object" && "password" in credential) maskGithubValue(credential.password);
  }
}

function say(message) {
  process.stdout.write(`${message}\n`);
}

function redact(text) {
  return String(text)
    .replace(/\b(sb_secret_[A-Za-z0-9_-]+)/g, "[REDACTED_SECRET]")
    .replace(/\b(sb_publishable_[A-Za-z0-9_-]+)/g, "[REDACTED_PUBLISHABLE_KEY]")
    .replace(/\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_JWT]")
    .replace(/((?:[?&#]|\b)(?:access_token|refresh_token|token_hash|token|code|password)=)[^&#\s]+/gi, "$1[REDACTED_AUTH_VALUE]")
    .replace(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s]+(@)/gi, "$1[REDACTED_PASSWORD]$2")
    .replace(/^(SECRET_KEY|SERVICE_ROLE_KEY|ANON_KEY|JWT_SECRET|S3_PROTOCOL_ACCESS_KEY_ID|S3_PROTOCOL_ACCESS_KEY_SECRET)=.*$/gm, "$1=[REDACTED]");
}

function run(binary, args, { cwd = projectRoot, env = process.env, quiet = false } = {}) {
  const result = execFileSync(binary, args, {
    cwd,
    env: { ...env, SUPABASE_TELEMETRY_DISABLED: "1" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
  });
  if (!quiet && !captureChildOutput && process.env.GITHUB_ACTIONS !== "true" && result.trim()) process.stdout.write(redact(result));
  return result;
}

function hostListenerEvidence(port) {
  if (process.platform !== "darwin") return run("ss", ["-ltnH", "sport = :" + port], { quiet: true }).trim();
  try {
    const output = run("lsof", ["-nP", "-a", "-iTCP:" + port, "-sTCP:LISTEN", "-F", "n"], { quiet: true });
    return normalizeDarwinListenerEvidence(output, port);
  } catch (error) {
    // lsof exits with status 1, and no stderr, when the selected port has no listener.
    if (error?.status === 1 && !String(error?.stderr ?? "").trim() && !String(error?.stdout ?? "").trim()) return "";
    throw error;
  }
}

function runPackage(script, env = loadQaEnv(), args = []) {
  say(`\n$ npm run ${script}`);
  return run("npm", ["run", script, ...(args.length ? ["--", ...args] : [])], { cwd: projectRoot, env });
}

function runNpx(args, env = loadQaEnv()) {
  say(`\n$ npx ${args.join(" ")}`);
  return run("npx", args, { cwd: projectRoot, env });
}

async function recordCheck(results, label, operation, diagnosticGroup) {
  say("\n[QA] " + label);
  const startedAt = Date.now();
  let captured = "";
  let exitCode = 0;
  let signal;
  let passed = false;
  captureChildOutput = true;
  try {
    const result = await operation();
    captured = typeof result === "string" ? result : "";
    passed = true;
  } catch (error) {
    const output = [error?.stdout, error?.stderr, error?.message].map((value) => Buffer.isBuffer(value) ? value.toString("utf8") : String(value ?? "")).join("\n");
    captured = output;
    exitCode = Number.isInteger(error?.status) ? error.status : Number.isInteger(error?.code) ? error.code : 1;
    signal = typeof error?.signal === "string" ? error.signal : undefined;
  } finally {
    captureChildOutput = false;
  }
  const durationMs = Date.now() - startedAt;
  const failureDetails = passed ? {} : parseSafeFailure(captured, { exitCode, signal });
  const recoveryOperation = label === "synthetic encrypted database and Storage backup" ? "BACKUP"
    : label === "synthetic encrypted database and Storage restore rehearsal" ? "RESTORE" : undefined;
  if (!passed && recoveryOperation) {
    const stage = safeRecoveryFailureStage(captured, recoveryOperation);
    if (stage) {
      const reason = safeRecoveryDatabaseReason(captured);
      failureDetails.failed_test_ids = reason ? [stage, reason] : [stage];
      say(`[DIAGNOSTIC] synthetic recovery stage=${stage}${reason ? ` reason=${reason}` : ""}`);
      const detail = safeRecoveryDatabaseDetail(captured);
      if (detail) {
        const fields = [detail.sqlstate && `sqlstate=${detail.sqlstate}`, detail.table && `table=${detail.table}`,
          detail.constraint && `constraint=${detail.constraint}`, detail.operation && `operation=${detail.operation}`].filter(Boolean);
        say(`[DIAGNOSTIC] synthetic recovery database ${fields.join(" ")}`);
      }
    }
  }
  if (!passed && label.includes("db-lint")) {
    const migrationDirectory = join(projectRoot, "supabase", "migrations");
    const migrationSources = existsSync(migrationDirectory)
      ? readdirSync(migrationDirectory).filter((name) => /^\d{14}_[A-Za-z0-9_-]+\.sql$/.test(name)).sort().map((name) => ({
        path: "supabase/migrations/" + name,
        content: readFileSync(join(migrationDirectory, name), "utf8"),
      })) : [];
    for (const diagnostic of safeDatabaseLintDiagnostics(captured, migrationSources)) {
      const fields = [diagnostic.migration, diagnostic.routine,
        diagnostic.functionLine ? "function line " + diagnostic.functionLine : undefined,
        diagnostic.line ? "statement line " + diagnostic.line : undefined,
        diagnostic.sqlstate ? "SQLSTATE " + diagnostic.sqlstate : undefined, diagnostic.category].filter(Boolean);
      say("[DIAGNOSTIC] database_lint " + fields.join("; "));
    }
  }
  if (!passed && label === "npm audit") {
    const diagnostic = safeNpmAuditDiagnostic(captured);
    if (diagnostic.kind === "vulnerability_report") {
      say(`[DIAGNOSTIC] npm_audit total=${diagnostic.total}`);
      for (const item of diagnostic.items) say(`[DIAGNOSTIC] npm_advisory package=${item.name} severity=${item.severity} range=${item.range} id=${item.advisories.join(",") || "not-included"}`);
    } else {
      say(`[DIAGNOSTIC] npm_audit kind=${diagnostic.kind}${diagnostic.code ? ` code=${diagnostic.code}` : ""}${diagnostic.category ? ` category=${diagnostic.category}` : ""}`);
    }
  }
  let records = [];
  if (diagnosticGroup === "rest_storage" || diagnosticGroup === "notifications" || diagnosticGroup === "institution_importer") {
    const parsed = parseCheckpointResults(diagnosticGroup, captured, passed ? 0 : exitCode, signal);
    records = [{ ...parsed, duration_ms: durationMs }];
  } else if (diagnosticGroup === "database") {
    const allRecords = parseStructuredDiagnostics(captured);
    const importerRecords = allRecords.filter((item) => item.group === "institution_importer")
      .map(({ substage: _substage, ...item }) => item);
    const pgtapRecords = allRecords.filter((item) => item.group === "database_pgtap");
    records = [...importerRecords, ...pgtapRecords,
      ...allRecords.filter((item) => item.group !== "institution_importer" && item.group !== "database_pgtap")];
    if (records.length === 0 && !passed) {
      const runnerFailure = parseSafeFailure(captured, { exitCode, signal });
      records = [{ ...runnerFailure, group: "database_pgtap", substage: "not_run", name: "database test runner", status: "failed", failedTests: 1 }];
    }
    const failures = pgtapRecords.filter((item) => item.status !== "passed");
    const groupStatus = passed && pgtapRecords.length > 0 && failures.length === 0 ? "passed" : "failed";
    const executedTests = pgtapRecords.reduce((sum, item) => sum + (item.executed_tests ?? 0), 0);
    const passedTests = pgtapRecords.reduce((sum, item) => sum + (item.passed_tests ?? 0), 0);
    const failedTests = pgtapRecords.reduce((sum, item) => sum + (item.failed_tests ?? 0), 0);
    const discoveredTests = pgtapRecords.reduce((sum, item) => sum + (item.discovered_tests ?? 0), 0);
    const skippedTests = pgtapRecords.reduce((sum, item) => sum + (item.skipped_tests ?? 0), 0);
    const notStartedTests = pgtapRecords.reduce((sum, item) => sum + (item.not_started_tests ?? 0), 0);
    const failedTestIds = failures.flatMap((item) => item.failed_test_ids ?? []);
    const failureCategory = failures.find((item) => item.failure_category)?.failure_category ?? (groupStatus === "failed" ? failureDetails.failure_category : undefined);
    records.unshift({ group: "database", status: groupStatus, exit_code: passed ? 0 : exitCode, duration_ms: durationMs,
      discovered_tests: discoveredTests, executed_tests: executedTests, passed_tests: passedTests,
      failed_tests: failedTests, skipped_tests: skippedTests, not_started_tests: notStartedTests,
      ...(failedTestIds.length ? { failed_test_ids: failedTestIds } : {}),
      ...(failureCategory ? { failure_category: failureCategory } : {}),
      failures: failures.flatMap((item) => item.failures ?? []),
      source_files: [...new Set(pgtapRecords.flatMap((item) => item.source_files ?? []))] });
  } else if (diagnosticGroup === "playwright") {
    const reportPath = join(projectRoot, ".qa", "playwright-diagnostics.json");
    let report;
    try { if (existsSync(reportPath)) report = sanitizePlaywrightReport(JSON.parse(readFileSync(reportPath, "utf8"))); } catch {}
    if (report) {
      const reconciled = reconcilePlaywrightProcessResult(report, { passed, exitCode, signal, failureDetails });
      records = reconciled ? [{ ...reconciled, duration_ms: durationMs }] : [];
    }
    else records = [{ ...failureDetails, group: "playwright", status: passed ? "passed" : "failed", duration_ms: durationMs }];
    if (process.env.ZEVUNIO_QA_SCOPE === "focused" && report?.discovered_tests !== 10) {
      records = [{ group: "playwright", status: "failed", discovered_tests: report?.discovered_tests ?? 0,
        executed_tests: report?.executed_tests ?? 0, passed_tests: report?.passed_tests ?? 0,
        failed_tests: 1, not_started_tests: Math.max(0, 10 - (report?.discovered_tests ?? 0)),
        failed_test_ids: ["PLAYWRIGHT-FOCUSED-INVENTORY"], failure_category: "setup_error",
        failures: [{ id: "PLAYWRIGHT-FOCUSED-INVENTORY", category: "setup_error" }], duration_ms: durationMs }];
    }
  } else {
    const nodeSummary = parseNodeTestSummary(captured);
    const safeGroup = label === "synthetic encrypted database and Storage backup" ? "synthetic_backup"
      : label === "synthetic encrypted database and Storage restore rehearsal" ? "synthetic_restore"
      : label.includes("db-lint") ? "database_lint" : label.includes("db-migration-list") ? "migration_list" : label.includes("db-types") ? "database_types"
      : label.includes("npm audit") ? "dependency_audit" : label.includes("institution-search") ? "institution_search"
        : label.includes("academic-catalog") ? "academic_catalog" : label.includes("search-matrix") ? "search_matrix"
          : label.includes("retention") ? "retention" : label.includes("typecheck") ? "typecheck"
            : label.includes("build") ? "build" : label.includes("review-communications") ? "review_communications"
              : label.includes("request-auth-header") ? "request_auth_header" : label.includes("qa-isolation") ? "qa_isolation"
                : label.includes("performance") ? "performance" : label.endsWith(" lint") ? "lint" : "other_check";
    if (safeGroup === "database_lint" && !passed) {
      const migrationDirectory = join(projectRoot, "supabase", "migrations");
      const migrationSources = existsSync(migrationDirectory)
        ? readdirSync(migrationDirectory).filter((name) => /^\d{14}_[A-Za-z0-9_-]+\.sql$/.test(name)).sort().map((name) => ({
          path: "supabase/migrations/" + name,
          content: readFileSync(join(migrationDirectory, name), "utf8"),
        })) : [];
      const findings = safeDatabaseLintDiagnostics(captured, migrationSources);
      records = [{ group: safeGroup, status: "failed", exit_code: exitCode, duration_ms: durationMs,
        discovered_tests: findings.length, executed_tests: findings.length, passed_tests: 0, failed_tests: findings.length,
        not_started_tests: 0, failure_category: findings[0]?.category ?? failureDetails.failure_category ?? "unknown_failure",
        failures: findings }];
    } else records = [{ ...failureDetails, group: safeGroup, status: passed ? "passed" : "failed", duration_ms: durationMs, ...(nodeSummary ?? {}) }];
  }
  const primary = records[0];
  results.push(...records);
  if (primary?.status === "passed") say("[PASS] " + (primary.group ?? "check") + (primary.executed_tests !== undefined ? " (" + primary.executed_tests + " tests)" : ""));
  else say("[FAIL] " + (primary?.group ?? "check") + " (" + (primary?.failure_category ?? "test_failure") + (primary?.failed_test_ids?.length ? "; " + primary.failed_test_ids.join(", ") : "") + ")");
}

function parseEnvFile(contents) {
  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const delimiter = line.indexOf("=");
    if (delimiter < 1 || line.startsWith("#")) continue;
    values[line.slice(0, delimiter)] = line.slice(delimiter + 1).replace(/^"|"$/g, "");
  }
  return values;
}

function loadQaEnv() {
  const envPath = join(projectRoot, ".env.local");
  if (!existsSync(envPath)) throw new Error("The isolated QA environment has not been started.");
  const env = { ...process.env, ...parseEnvFile(readFileSync(envPath, "utf8")), SUPABASE_TELEMETRY_DISABLED: "1" };
  if (QA_PROFILE_NAME === "phase9e1" && process.env.GITHUB_ACTIONS === "true") {
    // This key and policy scope exist only in the marker-verified disposable
    // hosted profile. Production remains disabled unless its own configuration
    // and legal/policy review are separately approved.
    const syntheticKey = randomBytes(32).toString("base64");
    const syntheticBackupKey = randomBytes(32).toString("base64");
    const syntheticWorkerToken = randomBytes(32).toString("base64url");
    maskGithubValue(syntheticKey);
    maskGithubValue(syntheticBackupKey);
    maskGithubValue(syntheticWorkerToken);
    Object.assign(env, {
      ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED: "true",
      ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED: "true",
      ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_VERSION: "synthetic_qa_v1",
      ZEVUNIO_EXPORT_ACTIVE_KEY_VERSION: "synthetic_qa_v1",
      ZEVUNIO_EXPORT_KEY_SYNTHETIC_QA_V1_BASE64: syntheticKey,
      ZEVUNIO_SYNTHETIC_BACKUP_CREATE: "1",
      ZEVUNIO_SYNTHETIC_BACKUP_RESTORE: "1",
      ZEVUNIO_BACKUP_ACTIVE_KEY_VERSION: "synthetic_qa_v1",
      ZEVUNIO_BACKUP_KEY_SYNTHETIC_QA_V1_BASE64: syntheticBackupKey,
      ZEVUNIO_PRIVACY_WORKER_TOKEN: syntheticWorkerToken,
    });
  }
  return env;
}

function environmentFromSupabaseStatus() {
  const output = run("npx", ["supabase", "status", "--workdir", projectRoot, "--output", "env"], { quiet: true });
  return parseEnvFile(output);
}

function requireEmptyQaPath() {
  if (existsSync(markerPath) || existsSync(projectRoot) || existsSync(qaRoot)) {
    throw new Error("An unmarked or existing QA directory was found. Refusing to overwrite or remove it.");
  }
}

function shouldCopy(sourcePath) {
  const rel = relative(repositoryRoot, sourcePath);
  if (!rel) return true;
  const parts = rel.split(sep);
  // Exclude generated mobile toolchains and builds as well as web artifacts.
  // They are expensive to copy, are regenerated by their owning tool, and do
  // not belong in the isolated source snapshot.
  const blocked = new Set([".git", ".next", ".dart_tool", ".gradle", "build", "node_modules", ".qa", ".supabase", ".vercel", ".codex", ".agents", "test-results", "playwright-report", "coverage", "dist", "out"]);
  if (parts.some((part) => blocked.has(part) || part === ".temp")) return false;
  if (shouldExcludePermissionReviewDataset(rel, publicDataOnly)) return false;
  const name = parts.at(-1) ?? "";
  if (name.startsWith(".env") && name !== ".env.example") return false;
  if (name === ".local-test-credentials.json" || name.endsWith(".dump") || name.endsWith(".backup")) return false;
  return true;
}

function updateIsolatedSupabaseConfig() {
  const configPath = join(projectRoot, "supabase", "config.jsonc");
  let config = readFileSync(configPath, "utf8");
  const replacements = [
    [/"project_id"\s*:\s*"Zevunio"/, `"project_id": "${QA_PROJECT_ID}"`],
    [/"port"\s*:\s*54321/, `"port": ${QA_PORTS.api}`],
    [/"port"\s*:\s*54322/, `"port": ${QA_PORTS.database}`],
    [/"shadow_port"\s*:\s*54320/, `"shadow_port": ${QA_PORTS.shadow}`],
    [/"port"\s*:\s*54329/, `"port": ${QA_PORTS.pooler}`],
    [/"port"\s*:\s*54323/, `"port": ${QA_PORTS.studio}`],
    [/"port"\s*:\s*54324/, `"port": ${QA_PORTS.mailpit}`],
    [/"smtp_port"\s*:\s*54325/, `"smtp_port": ${QA_PORTS.smtp}`],
    [/"port"\s*:\s*54327/, `"port": ${QA_PORTS.analytics}`],
    [/"inspector_port"\s*:\s*8083/, `"inspector_port": ${QA_PORTS.edgeInspector}`],
    [/http:\/\/127\.0\.0\.1:3000/g, `http://127.0.0.1:${QA_PORTS.app}`],
    [/http:\/\/localhost:3000/g, `http://localhost:${QA_PORTS.app}`],
  ];
  for (const [pattern, replacement] of replacements) {
    if (pattern.test(config)) config = config.replace(pattern, replacement);
    else if (!String(pattern).includes("http")) throw new Error(`Could not safely relocate a Supabase config value: ${pattern}.`);
    pattern.lastIndex = 0;
  }
  // The full disposable browser suite performs many legitimate account and
  // route-role sign-ins within Supabase Auth's five-minute per-IP window. Raise
  // only this copied QA project's quota; tracked local and production policy
  // remain unchanged and cannot consume this setting.
  const qaAuthRateLimit = config.replace(/("sign_in_sign_ups"\s*:\s*)30/, "$1 300");
  if (qaAuthRateLimit === config) throw new Error("Could not configure the isolated synthetic Auth test quota.");
  config = qaAuthRateLimit;
  // This value is raised only in the copied disposable QA project so mobile
  // integration can exercise signup, resend and recovery through Mailpit.
  // Tracked local and production email limits remain unchanged.
  const qaEmailRateLimit = config.replace(/("email_sent"\s*:\s*)2/, "$1 30");
  if (qaEmailRateLimit === config) throw new Error("Could not configure the isolated Mailpit email test quota.");
  config = qaEmailRateLimit;
  writeFileSync(configPath, config);
}

function createIsolatedProject() {
  requireEmptyQaPath();
  mkdirSync(qaRoot, { recursive: true });
  mkdirSync(projectRoot);
  for (const name of readdirSync(repositoryRoot)) {
    const sourcePath = join(repositoryRoot, name);
    if (shouldCopy(sourcePath)) cpSync(sourcePath, join(projectRoot, name), { recursive: true, filter: shouldCopy });
  }
  symlinkSync(join(repositoryRoot, "node_modules"), join(projectRoot, "node_modules"), "dir");
  updateIsolatedSupabaseConfig();
  const marker = {
    disposable: true,
    markerVersion: QA_PROFILE.markerVersion,
    profile: QA_PROFILE_NAME,
    markerId: randomBytes(24).toString("hex"),
    projectId: QA_PROJECT_ID,
    databaseContainer: QA_CONTAINER,
    networkName: QA_PROFILE.networkName,
    networkId: null,
    createdAt: new Date().toISOString(),
    ports: { ...QA_PORTS },
    excludedServices: [...QA_PROFILE.excludeServices],
  };
  writeFileSync(markerPath, `${JSON.stringify(marker, null, 2)}\n`, { mode: 0o600, flag: "wx" });
  chmodSync(markerPath, 0o600);
  return marker;
}

function syncIsolatedSources() {
  if (!existsSync(projectRoot) || !existsSync(markerPath)) throw new Error("Refusing to synchronize an unmarked QA directory.");
  readMarker();
  for (const name of readdirSync(repositoryRoot)) {
    const sourcePath = join(repositoryRoot, name);
    if (shouldCopy(sourcePath)) cpSync(sourcePath, join(projectRoot, name), { recursive: true, force: true, filter: shouldCopy });
  }
  updateIsolatedSupabaseConfig();
  const isolatedNodeModules = join(projectRoot, "node_modules");
  if (!existsSync(isolatedNodeModules)) symlinkSync(join(repositoryRoot, "node_modules"), isolatedNodeModules, "dir");
}

function readMarker() {
  if (!existsSync(markerPath) || !existsSync(projectRoot)) throw new Error("No initialized isolated QA project exists.");
  const marker = JSON.parse(readFileSync(markerPath, "utf8"));
  if (marker.disposable !== true || marker.markerVersion !== QA_PROFILE.markerVersion
    || (marker.profile ?? "phase41") !== QA_PROFILE_NAME || marker.projectId !== QA_PROJECT_ID
    || marker.databaseContainer !== QA_CONTAINER || marker.ports?.api !== QA_PORTS.api
    || marker.ports?.database !== QA_PORTS.database || marker.ports?.app !== QA_PORTS.app) {
    throw new Error("The QA directory marker is invalid. No files or databases were changed.");
  }
  return marker;
}

function processEnvironment(marker, status = {}) {
  const content = [
    `NEXT_PUBLIC_APP_URL=http://127.0.0.1:${QA_PORTS.app}`,
    `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${QA_PORTS.api}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY ?? ""}`,
    `SUPABASE_SECRET_KEY=${status.SECRET_KEY ?? ""}`,
    `ZEVUNIO_QA_PROFILE=${QA_PROFILE_NAME}`,
    `ZEVUNIO_QA_MODE=1`,
    `ZEVUNIO_QA_PROJECT_ID=${QA_PROJECT_ID}`,
    `ZEVUNIO_QA_PROJECT_ROOT=${projectRoot}`,
    `ZEVUNIO_QA_MARKER_PATH=${markerPath}`,
    `ZEVUNIO_QA_MARKER_ID=${marker.markerId}`,
    `ZEVUNIO_LOCAL_DB_CONTAINER=${QA_CONTAINER}`,
    `ZEVUNIO_LOCAL_MAILPIT_URL=http://127.0.0.1:${QA_PORTS.mailpit}`,
    `PLAYWRIGHT_APP_PORT=${QA_PORTS.app}`,
    "",
  ].join("\n");
  writeFileSync(join(projectRoot, ".env.local"), content, { mode: 0o600 });
  chmodSync(join(projectRoot, ".env.local"), 0o600);
  return { ...process.env, ...parseEnvFile(content), SUPABASE_TELEMETRY_DISABLED: "1" };
}

function restApiIsHealthy() {
  try {
    const httpStatus = execFileSync("curl", [
      "--silent", "--show-error", "--max-time", "3", "--output", "/dev/null", "--write-out", "%{http_code}",
      `http://127.0.0.1:${QA_PORTS.api}/rest/v1/`,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const statusCode = Number(httpStatus);
    return Number.isInteger(statusCode) && statusCode >= 200 && statusCode < 500;
  } catch {
    return false;
  }
}

function statusIsRunning() {
  try {
    run("npx", ["supabase", "status", "--workdir", projectRoot, "--output", "env"], { quiet: true });
    // `supabase status` can succeed while one container is stopped. In
    // particular, PostgREST can exit after `db reset` while Kong and the
    // database are still running. Check the endpoint the QA suite actually
    // uses before treating the stack as ready.
    return restApiIsHealthy();
  } catch {
    return false;
  }
}

function writeMarker(marker) {
  writeFileSync(markerPath, `${JSON.stringify(marker, null, 2)}\n`, { mode: 0o600 });
  chmodSync(markerPath, 0o600);
}

function ensureQaNetwork(marker) {
  if (!QA_PROFILE.loopbackOnly) return marker;
  if (!QA_PROFILE.networkName || marker.networkName !== QA_PROFILE.networkName) {
    throw new Error("The selected QA profile has no independently configured loopback network.");
  }
  const names = run("docker", ["network", "ls", "--filter", `name=^${QA_PROFILE.networkName}$`, "--format", "{{.Name}}"], { quiet: true }).trim().split(/\r?\n/).filter(Boolean);
  if (names.length > 1 || (names.length === 1 && names[0] !== QA_PROFILE.networkName)) {
    throw new Error("A similarly named Docker network exists; refusing to attach the disposable project.");
  }
  if (names.length === 0) {
    if (marker.networkId) throw new Error("The marker references a missing QA network. Refusing to replace its identity.");
    marker.networkId = run("docker", [
      "network", "create", "--driver", "bridge",
      "--opt", "com.docker.network.bridge.host_binding_ipv4=127.0.0.1",
      "--label", `com.zevunio.qa.profile=${QA_PROFILE_NAME}`,
      "--label", `com.zevunio.qa.marker-id=${marker.markerId}`,
      QA_PROFILE.networkName,
    ], { quiet: true }).trim();
  }
  const inspected = run("docker", ["network", "inspect", QA_PROFILE.networkName, "--format",
    '{{.Id}}|{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}|{{index .Labels "com.zevunio.qa.profile"}}|{{index .Labels "com.zevunio.qa.marker-id"}}'], { quiet: true }).trim().split("|");
  if (inspected[1] !== "127.0.0.1" || inspected[2] !== QA_PROFILE_NAME || inspected[3] !== marker.markerId
    || (marker.networkId && marker.networkId !== inspected[0])) {
    throw new Error("The QA network identity or localhost-only binding could not be verified.");
  }
  marker.networkId = inspected[0];
  writeMarker(marker);
  return marker;
}

function verifyLoopbackNetworkPublishing(marker) {
  if (!QA_PROFILE.loopbackOnly) return marker;
  if (marker.loopbackProbe?.passed === true && marker.loopbackProbe.networkId === marker.networkId) {
    say("Reusing the passing loopback probe evidence for the same marked Docker network.");
    return marker;
  }

  const port = 57981;
  const probeName = "zevunio-" + QA_PROFILE_NAME + "-binding-" + marker.markerId.slice(0, 10);
  const priorListener = hostListenerEvidence(port);
  if (priorListener) throw new Error("The reserved loopback probe port is already in use on the GitHub runner.");
  let evidence;
  try {
    run("docker", [
      "run", "--detach", "--name", probeName, "--network", QA_PROFILE.networkName,
      "--publish", "127.0.0.1:" + port + ":8080", "node:22-alpine", "node", "-e",
      "require('http').createServer((_req,res)=>{res.writeHead(200,{'content-type':'text/plain'});res.end('zevunio-loopback-probe-ready')}).listen(8080,'0.0.0.0')",
    ], { quiet: true });

    let responseBody = "";
    for (let attempt = 0; attempt < 24; attempt += 1) {
      try {
        responseBody = run("curl", [
          "--fail", "--silent", "--show-error", "--max-time", "2",
          "http://127.0.0.1:" + port + "/",
        ], { quiet: true }).trim();
        if (responseBody) break;
      } catch {
        // The next bounded attempt allows the harmless probe server to start.
      }
      execFileSync("sleep", ["0.25"], { stdio: "ignore" });
    }
    if (responseBody !== "zevunio-loopback-probe-ready") {
      throw new Error("The harmless Docker loopback probe did not answer on 127.0.0.1.");
    }

    const inspected = run("docker", [
      "inspect", "--format", "{{json .HostConfig.PortBindings}}|{{json .NetworkSettings.Ports}}", probeName,
    ], { quiet: true }).trim();
    const delimiter = inspected.indexOf("|");
    if (delimiter < 1) throw new Error("Docker did not return the expected compact loopback probe inspection.");
    let hostConfigBindings;
    let effectiveBindings;
    try {
      hostConfigBindings = JSON.parse(inspected.slice(0, delimiter));
      effectiveBindings = JSON.parse(inspected.slice(delimiter + 1));
    } catch {
      throw new Error("Docker returned malformed loopback probe binding evidence.");
    }
    const dockerPortOutput = run("docker", ["port", probeName, "8080/tcp"], { quiet: true });
    const listenerOutput = hostListenerEvidence(port);
    evidence = assertLoopbackProbeEvidence({
      expectedPort: port,
      dockerPortOutput,
      hostConfigBindings,
      effectiveBindings,
      listenerOutput,
    });

    let sourceAddress;
    if (process.platform === "darwin") {
      const route = run("route", ["-n", "get", "default"], { quiet: true });
      const interfaceName = route.match(/^\s*interface:\s*([A-Za-z0-9._-]{1,32})\s*$/m)?.[1];
      const interfaceOutput = interfaceName ? run("ifconfig", [interfaceName], { quiet: true }) : "";
      sourceAddress = parseDarwinDefaultRouteIPv4(route, interfaceOutput) ?? undefined;
    } else {
      const route = run("ip", ["-4", "route", "get", "1.1.1.1"], { quiet: true });
      sourceAddress = route.match(/\bsrc\s+([0-9.]+)/)?.[1];
    }
    if (!sourceAddress || sourceAddress.startsWith("127.")) {
      throw new Error("The GitHub runner did not expose a usable non-loopback IPv4 address for the binding probe.");
    }
    let nonLoopbackReached = false;
    try {
      execFileSync("curl", [
        "--noproxy", "*", "--fail", "--silent", "--show-error", "--connect-timeout", "1", "--max-time", "2",
        "--output", "/dev/null", "http://" + sourceAddress + ":" + port + "/",
      ], { encoding: "utf8", stdio: ["ignore", "ignore", "ignore"] });
      nonLoopbackReached = true;
    } catch {
      nonLoopbackReached = false;
    }
    if (nonLoopbackReached) {
      throw new Error("The harmless probe was reachable through a non-loopback runner address.");
    }
  } finally {
    try {
      run("docker", ["rm", "--force", probeName], { quiet: true });
    } catch {
      // Cleanup is limited to this marker-derived, short-lived probe container.
    }
  }

  marker.loopbackProbe = {
    passed: true,
    networkId: marker.networkId,
    port,
    dockerEffectiveHost: "127.0.0.1",
    listenerCount: evidence.listenerCount,
    loopbackReachable: true,
    nonLoopbackRejected: true,
    testedAt: new Date().toISOString(),
  };
  writeMarker(marker);
  say("Docker loopback probe passed: effective 127.0.0.1:" + port
    + " mapping, loopback HTTP response, non-loopback connection refused, "
    + evidence.listenerCount + " host socket listener(s) observed.");
  return marker;
}

/** Supabase CLI omits HostIp on its published ports, so verify Docker's default before starting any service. */
function verifyDefaultLoopbackPublishing(marker) {
  if (!QA_PROFILE.loopbackOnly) return marker;
  const port = 57982;
  const probeName = "zevunio-" + QA_PROFILE_NAME + "-default-binding-" + marker.markerId.slice(0, 10);
  if (hostListenerEvidence(port)) throw new Error("The reserved Docker default-binding probe port is already in use.");
  try {
    run("docker", [
      "run", "--detach", "--name", probeName, "--network", QA_PROFILE.networkName,
      "--label", `com.zevunio.qa.profile=${QA_PROFILE_NAME}`,
      "--label", `com.zevunio.qa.marker-id=${marker.markerId}`,
      "--publish", `${port}:8080`, "node:22-alpine", "node", "-e",
      "require('http').createServer((_req,res)=>{res.writeHead(200,{'content-type':'text/plain'});res.end('zevunio-default-binding-probe-ready')}).listen(8080,'0.0.0.0')",
    ], { quiet: true });
    let responseBody = "";
    for (let attempt = 0; attempt < 24; attempt += 1) {
      try {
        responseBody = run("curl", ["--fail", "--silent", "--show-error", "--max-time", "2",
          `http://127.0.0.1:${port}/`], { quiet: true }).trim();
        if (responseBody) break;
      } catch {
        // Bounded readiness probe for this short-lived synthetic listener.
      }
      execFileSync("sleep", ["0.25"], { stdio: "ignore" });
    }
    if (responseBody !== "zevunio-default-binding-probe-ready") {
      throw new Error("Docker's default-binding probe did not answer on 127.0.0.1.");
    }
    const inspected = run("docker", ["inspect", "--format", "{{json .HostConfig.PortBindings}}|{{json .NetworkSettings.Ports}}", probeName], { quiet: true }).trim();
    const delimiter = inspected.indexOf("|");
    if (delimiter < 1) throw new Error("Docker returned malformed default-binding evidence.");
    let hostConfigBindings;
    let effectiveBindings;
    try {
      hostConfigBindings = JSON.parse(inspected.slice(0, delimiter));
      effectiveBindings = JSON.parse(inspected.slice(delimiter + 1));
    } catch {
      throw new Error("Docker returned malformed default-binding evidence.");
    }
    const dockerPortOutput = run("docker", ["port", probeName, "8080/tcp"], { quiet: true });
    assertDefaultLoopbackBindingEvidence({ expectedPort: port, dockerPortOutput, hostConfigBindings, effectiveBindings });
    const listeners = hostListenerEvidence(port);
    if (!listeners || listeners.split(/\r?\n/).some((line) => !new RegExp(`(?:^|\\s)127\\.0\\.0\\.1:${port}(?:\\s|$)`).test(line))) {
      throw new Error("Docker's default binding created a wildcard, IPv6, or missing host listener.");
    }
  } finally {
    try {
      run("docker", ["rm", "--force", probeName], { quiet: true });
    } catch {
      // Cleanup is limited to this marker-derived, short-lived probe container.
    }
  }
  marker.defaultBindingProbe = { passed: true, networkId: marker.networkId, port, hostAddress: "127.0.0.1", testedAt: new Date().toISOString() };
  writeMarker(marker);
  say("Docker default published-port probe passed on 127.0.0.1 before Supabase startup.");
  return marker;
}

function stopNewQaContainersGracefully() {
  if (!QA_PROFILE.loopbackOnly) return;
  const permitted = ["studio", "analytics", "vector", "edge_runtime", "inbucket", "kong", "rest", "realtime", "auth", "storage", "pg_meta", "db"]
    .map((service) => `supabase_${service}_${QA_PROJECT_ID}`);
  const running = run("docker", ["ps", "--filter", `label=com.docker.compose.project=${QA_PROJECT_ID}`, "--format", "{{.Names}}"], { quiet: true })
    .trim().split(/\r?\n/).filter(Boolean);
  if (running.some((name) => !permitted.includes(name))) {
    throw new Error("The disposable project has an unexpected container. Refusing automated shutdown.");
  }
  const order = permitted.filter((name) => name !== `supabase_db_${QA_PROJECT_ID}`);
  order.push(`supabase_db_${QA_PROJECT_ID}`);
  for (const name of order) {
    if (!running.includes(name)) continue;
    run("docker", ["stop", "--timeout", "300", name], { quiet: true });
  }
}

function writeEnvironmentFromStatus(marker) {
  const status = environmentFromSupabaseStatus();
  for (const value of Object.values(status)) maskGithubValue(value);
  let apiPort;
  let databasePort;
  try {
    apiPort = new URL(status.API_URL ?? "").port;
    const databaseUrl = new URL(status.DB_URL ?? "");
    databasePort = databaseUrl.port;
    if (databaseUrl.pathname !== "/postgres") databasePort = "";
  } catch {
    throw new Error("Supabase returned malformed local endpoints; refusing to write the QA environment.");
  }
  if (apiPort !== String(QA_PORTS.api) || databasePort !== String(QA_PORTS.database)
    || !status.PUBLISHABLE_KEY?.startsWith("sb_publishable_") || !status.SECRET_KEY?.startsWith("sb_secret_")) {
    throw new Error("Supabase returned an unexpected endpoint or missing local keys; refusing to write the QA environment.");
  }
  return processEnvironment(marker, status);
}

function startSupabase(marker) {
  marker = ensureQaNetwork(marker);
  marker = verifyLoopbackNetworkPublishing(marker);
  marker = verifyDefaultLoopbackPublishing(marker);
  if (!statusIsRunning()) {
    say(`Starting isolated Supabase project ${QA_PROJECT_ID} on its reserved QA ports.`);
    const args = ["supabase", "start", "--workdir", projectRoot, "--log-level", "error"];
    if (marker.networkId) args.push("--network-id", marker.networkId);
    if (QA_PROFILE.excludeServices.length) args.push("--exclude", QA_PROFILE.excludeServices.join(","));
    try {
      run("npx", args, { quiet: true });
    } catch (error) {
      if (QA_PROFILE.loopbackOnly) stopNewQaContainersGracefully();
      const details = [error?.stderr, error?.stdout].filter(Boolean).map((value) => String(value)).join("\n");
      const safeDetails = details ? "\n" + redact(details).slice(-5000) : "";
      throw new Error("The isolated Supabase CLI could not start or download its required official images." + safeDetails);
    }
    if (!restApiIsHealthy()) {
      // The CLI may regard the remaining containers as running and leave a
      // cleanly-exited PostgREST container stopped. Start only this project's
      // known PostgREST container, then fail closed if its loopback route is
      // still unhealthy.
      try {
        run("docker", ["start", `supabase_rest_${QA_PROJECT_ID}`], { quiet: true });
      } catch {
        // The health check below provides the actionable failure without
        // surfacing container configuration or environment values.
      }
    }
    if (!restApiIsHealthy()) {
      if (QA_PROFILE.loopbackOnly) stopNewQaContainersGracefully();
      throw new Error("The isolated PostgREST service did not become healthy on its reserved loopback port.");
    }
  }
  const env = writeEnvironmentFromStatus(marker);
  try {
    assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  } catch (error) {
    if (QA_PROFILE.loopbackOnly) stopNewQaContainersGracefully();
    throw error;
  }
  return env;
}

async function prepare() {
  assertPublicDataOnlyQaRunner(process.env);
  const marker = existsSync(markerPath) ? (syncIsolatedSources(), readMarker()) : createIsolatedProject();
  startSupabase(marker);
  const env = loadQaEnv();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  say(`Resetting only the marked disposable database ${QA_PROJECT_ID} at port ${QA_PORTS.database}.`);
  run("npx", ["supabase", "db", "reset", "--workdir", projectRoot, "--yes"], { env });
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  // Database reset can stop PostgREST while leaving Kong and PostgreSQL
  // healthy. Recheck and restore the API before any REST-backed import or test.
  startSupabase(marker);
  if (publicDataOnly) {
    say("[DATA] The permission-review institution CSV is excluded from the isolated CI snapshot and will not be imported.");
  } else {
    run("node", ["scripts/import-institution-directory.mjs", "--file", "supabase/reference-data/institutions.csv"], { env });
  }
  runPackage("db:import:institutions:national", env);
  runPackage("db:seed:opportunities", env);
  runPackage("db:bootstrap:test-users", env);
  maskSyntheticCredentialPasswords();
  say(`Isolated QA project is prepared with the migration chain, public institution reference data, synthetic opportunities and synthetic role accounts. Playwright starts the app at http://127.0.0.1:${QA_PORTS.app} during browser checks.`);
}

async function runFullQa() {
  const qaScope = process.env.ZEVUNIO_QA_SCOPE ?? "full";
  if (!["focused", "full"].includes(qaScope)) throw new Error("QA scope must be focused or full.");
  const focusedPlaywrightGrep = "student confirms email, logs in, gets protected access, and recovers a password|live web and authenticated mobile API student journey qualifies and reverses one referral reward|web and mobile bookmark and notification preference changes share persisted state|student upload distinguishes cookie, empty/malformed Authorization, invalid bearer, and valid bearer modes|authorised organiser cookie uploads require the trusted origin and do not mutate evidence on rejection|ambassador intake remains disabled and the public page clearly shows its unavailable state|ambassador dashboard is student-gated and administrator settings keep campaign publishing disabled|administrator ambassador work queues render while ordinary students cannot open them|axe scans representative public, student and administrator screens for WCAG 2.2 A/AA issues|malformed ambassador tracking links fail closed without caching";
  // Every run starts from a known marker-verified disposable database. Browser and
  // retention scenarios intentionally create persistent history, so merely
  // reusing the marked project's current database makes later runs depend on
  // which scenarios were run previously. prepare() verifies the independent
  // project marker before resetting only this disposable QA database, then
  // reloads synthetic fixtures and credentials.
  await prepare();
  let env = loadQaEnv();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  for (const artifactDirectory of ["test-results", "playwright-report"]) {
    const artifactPath = resolve(projectRoot, artifactDirectory);
    if (!artifactPath.startsWith(`${projectRoot}/`) || artifactPath === projectRoot) {
      throw new Error("Refusing to clear a browser artifact path outside the isolated QA project.");
    }
    rmSync(artifactPath, { recursive: true, force: true });
  }
  const results = [];
  env.ZEVUNIO_QA_PLAYWRIGHT_REPORT = join(projectRoot, ".qa", "playwright-diagnostics.json");
  const playwrightDiagnosticPath = env.ZEVUNIO_QA_PLAYWRIGHT_REPORT;
  if (existsSync(playwrightDiagnosticPath)) rmSync(playwrightDiagnosticPath, { force: true });
  const focusedChecks = [
    "qa:isolated:db-lint",
    "qa:isolated:db-migration-list",
    "qa:isolated:db-test",
    publicDataOnly ? "REST and Storage authorization (public-data-only)" : "db:test:api",
    "db:test:notifications",
    "lint",
    "typecheck",
    "test:campus-ambassador-growth",
  ];
  const fullChecks = [
    "qa:isolated:db-lint",
    "qa:isolated:db-migration-list",
    "qa:isolated:db-test",
    publicDataOnly ? "REST and Storage authorization (public-data-only)" : "db:test:api",
    "qa:isolated:institution-search",
    "db:test:notifications",
    "db:test:review-communications",
    "test:review-communications",
    "test:request-auth-header",
    "test:qa-isolation",
    "test:campus-ambassador-growth",
    "qa:isolated:academic-catalog",
    "qa:isolated:search-matrix",
    "qa:isolated:db-types",
    "db:test:retention",
    "lint",
    "typecheck",
  ];
  const checks = qaScope === "focused" ? focusedChecks : fullChecks;
  if (qaScope === "full" && QA_PROFILE_NAME === "phase9e1") {
    checks.splice(2, 0, "qa:isolated:erasure-catalog");
  }
  if (!QA_PROFILE.loopbackOnly) checks.splice(4, 0, "db:benchmark:notifications");
  for (const check of checks) {
    if (check === "REST and Storage authorization (public-data-only)") {
      await recordCheck(results, check, () => {
        say("\n$ node scripts/test-supabase-rest.mjs (without the permission-review CSV importer)");
        return run("node", ["scripts/test-supabase-rest.mjs"], { cwd: projectRoot, env });
      }, "rest_storage");
    } else {
      await recordCheck(results, "npm run " + check, () => runPackage(check, env), check === "qa:isolated:db-test" ? "database" : check === "db:test:notifications" ? "notifications" : undefined);
    }
  }
  await recordCheck(results, "npm run build", () => runPackage("build", env));
  await recordCheck(results, "npm audit", () => {
    say("$ npm audit --json");
    run("npm", ["audit", "--json"], { cwd: projectRoot, env });
  });
  const playwrightArgs = ["playwright", "test"];
  if (qaScope === "focused") playwrightArgs.push(
    "tests/e2e/auth.spec.ts",
    "tests/e2e/phase81d-live-student-journey.spec.ts",
    "tests/e2e/phase81e-security.spec.ts",
    "tests/e2e/phase42-closure.spec.ts",
    "tests/e2e/phase9d-ambassadors.spec.ts",
    "tests/e2e/phase9d3-growth.spec.ts",
    "--grep", focusedPlaywrightGrep,
  );
  await recordCheck(results, qaScope === "focused" ? "Focused Playwright failures" : "Playwright browser suite", () => runNpx(playwrightArgs, env), "playwright");
  if (qaScope === "full" && QA_PROFILE_NAME === "phase9e1"
      && env.ZEVUNIO_SYNTHETIC_BACKUP_CREATE === "1" && env.ZEVUNIO_SYNTHETIC_BACKUP_RESTORE === "1") {
    await recordCheck(results, "synthetic encrypted database and Storage backup", () => runPackage("qa:phase9e1:backup", env));
    await recordCheck(results, "synthetic encrypted database and Storage restore rehearsal", () => runPackage("qa:phase9e1:restore", env));
  }
  if (!QA_PROFILE.loopbackOnly) {
    await recordCheck(results, "authenticated opportunity performance suite", () => runPackage("qa:performance", env));
  } else {
    say("\n[SKIP] 50,000-opportunity benchmark is excluded by the Phase 8.1 owner authorization.");
  }
  await recordCheck(results, "volume-preserving stop of the isolated Supabase project", () => stopIsolatedProject());
  const summaryPath = join(qaRoot, "qa-summary.json");
  const markdownPath = join(qaRoot, "qa-diagnostics.md");
  const report = { completedAt: new Date().toISOString(), profile: QA_PROFILE_NAME, scope: qaScope,
    counts: summarizeQaChecks(results),
    checks: results };
  writeFileSync(summaryPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  chmodSync(summaryPath, 0o600);
  writeFileSync(markdownPath, renderQaSummary(report), { mode: 0o600 });
  chmodSync(markdownPath, 0o600);
  const failed = results.filter((item) => !item.substage && item.status === "failed");
  // This summary contains only the same allowlisted, normalized fields sent to
  // GITHUB_STEP_SUMMARY. Printing it here keeps diagnostics available in the
  // job log while still omitting raw child output and private test data.
  say(`\nQA scope: ${qaScope === "focused" ? "focused fixes, not full release acceptance" : "full acceptance"}`);
  say("\n" + renderQaSummary(report));
  say(`Sanitized local summary: ${markdownPath}`);
  if (failed.length) process.exitCode = 1;
}

async function runRecoveryQa() {
  if (QA_PROFILE_NAME !== "phase9e1" || process.env.GITHUB_ACTIONS !== "true") {
    throw new Error("Recovery-only acceptance is restricted to the Phase 9E.1 disposable hosted QA runner.");
  }
  await prepare();
  const env = loadQaEnv();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  const results = [];
  try {
    await recordCheck(results, "synthetic encrypted database and Storage backup", () => runPackage("qa:phase9e1:backup", env));
    if (results.at(-1)?.status === "passed") {
      await recordCheck(results, "synthetic encrypted database and Storage restore rehearsal", () => runPackage("qa:phase9e1:restore", env));
    } else {
      results.push({ group: "synthetic_restore", status: "failed", discovered_tests: 1, executed_tests: 0,
        passed_tests: 0, failed_tests: 0, not_started_tests: 1, failed_test_ids: ["RESTORE-NOT-RUN-BACKUP-FAILED"],
        failure_category: "dependency_failed" });
      say("[BLOCKED] restore not run because the synthetic backup did not pass.");
    }
  } finally {
    await recordCheck(results, "volume-preserving stop of the isolated Supabase project", () => stopIsolatedProject());
  }
  const qaRootPath = join(projectRoot, "..", "qa-diagnostics.md");
  const report = { completedAt: new Date().toISOString(), profile: QA_PROFILE_NAME, scope: "recovery-only",
    counts: summarizeQaChecks(results), checks: results };
  writeFileSync(join(projectRoot, "..", "qa-summary.json"), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  chmodSync(join(projectRoot, "..", "qa-summary.json"), 0o600);
  writeFileSync(qaRootPath, renderQaSummary(report), { mode: 0o600 });
  chmodSync(qaRootPath, 0o600);
  const failed = results.filter((item) => !item.substage && item.status === "failed");
  say("\nQA scope: synthetic backup/restore recovery only; browser and unrelated regression suites were not run.");
  say("\n" + renderQaSummary(report));
  say(`Sanitized local summary: ${qaRootPath}`);
  if (failed.length) process.exitCode = 1;
}

async function stopIsolatedProject() {
  const marker = readMarker();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env: loadQaEnv() });
  run("npx", ["supabase", "stop", "--project-id", marker.projectId, "--workdir", projectRoot], { quiet: true });
  say(`Stopped only the isolated ${QA_PROFILE_NAME} Supabase project ${marker.projectId}; its disposable volumes and local test report remain under .qa/${QA_PROFILE.rootName}/.`);
}

function usage() {
  return "Usage: node scripts/qa-isolated.mjs <start|prepare|browser|test|recovery|retention|notifications|notification-performance|performance|stop>";
}

async function main() {
  assertPublicDataOnlyQaRunner(process.env);
  const action = process.argv[2];
  if (action === "start") {
    const marker = existsSync(markerPath) ? (syncIsolatedSources(), readMarker()) : createIsolatedProject();
    startSupabase(marker);
    say(`Isolated Supabase is available at http://127.0.0.1:${QA_PORTS.api}. Start the QA app in ${projectRoot} with npm run dev -- --hostname 127.0.0.1 --port ${QA_PORTS.app}.`);
  } else if (action === "prepare") await prepare();
  else if (action === "browser") {
    // Some browser workflows create immutable moderation history. Rebuild only
    // the separately marked disposable QA project so every standalone browser
    // run starts from the same fixtures without rotating referenced accounts.
    await prepare();
    const env = loadQaEnv();
    assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
    try {
      // The QA Playwright config uses `next start` to avoid dev-server HMR/RSC
      // instability in long browser journeys. Build only inside the isolated
      // checkout after validating its independent environment marker.
      runPackage("db:types", env);
      runPackage("build", env);
      runNpx(["playwright", "test", ...process.argv.slice(3)], env);
    } catch (error) {
      const details = [error?.stdout, error?.stderr].filter(Boolean).map((value) => String(value)).join("\n");
      if (details) say(redact(details));
      throw error;
    }
  }
  else if (action === "test") await runFullQa();
  else if (action === "recovery") await runRecoveryQa();
  else if (action === "stop") await stopIsolatedProject();
  else if (action === "retention" || action === "notifications" || action === "notification-performance" || action === "performance") {
    syncIsolatedSources();
    readMarker();
    const env = loadQaEnv();
    assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
    const packageCommand = action === "retention" ? "db:test:retention"
      : action === "notifications" ? "db:test:notifications"
        : action === "notification-performance" ? "db:benchmark:notifications"
          : "qa:performance";
    runPackage(packageCommand, env, action === "performance" ? process.argv.slice(3) : []);
  } else throw new Error(usage());
}

main().catch((error) => {
  if (process.env.GITHUB_ACTIONS === "true") {
    const details = parseSafeFailure([error?.message, error?.stdout, error?.stderr].filter(Boolean).join("\n"), { exitCode: 1, signal: error?.signal });
    process.stderr.write("Isolated QA operation failed (" + (details.failure_category ?? "test_failure") + ").\n");
  } else {
    const message = error instanceof Error ? error.message : "The isolated QA operation failed.";
    process.stderr.write(`${redact(message)}\n`);
  }
  process.exitCode = 1;
});
