import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";

export const QA_DIAGNOSTIC_PREFIX = "ZEVUNIO_QA_DIAG ";
const CHECKPOINTS = Object.freeze({
  rest_storage: { prefix: "REST", total: 46, source: "scripts/test-supabase-rest.mjs" },
  notifications: { prefix: "NOTIFY", total: 5, source: "scripts/test-notification-worker.mjs" },
  institution_importer: { prefix: "IMPORT", total: 3, source: "scripts/test-institution-directory-import.mjs" },
});
const CATEGORIES = new Set(["assertion_mismatch","timeout","navigation_error","network_error","database_error","ambiguous_identifier","syntax_error","undefined_column","undefined_function","undefined_table","sql_lint_error","diagnostic_unavailable","permission_denied","unique_violation","setup_error","subprocess_error","test_failure","unknown_failure","not_run"]);
const PAGE_STATES = new Set(["login","student_recognition","recognition_review","recognition_unavailable","access_denied","not_found","error_state","empty_state","other"]);
const GROUPS = new Set(["database","database_importer","database_pgtap","rest_storage","notifications","playwright","institution_search","retention","lint","typecheck","build","review_communications","request_auth_header","qa_isolation","academic_catalog","search_matrix","database_lint","database_types","migration_list","dependency_audit","performance","synthetic_backup","synthetic_restore","other_check"]);
const SQL_ASSERTIONS = new Set(["ok","is","isnt","like","unlike","throws_ok","throws_like","throws_matching","lives_ok","results_eq","results_ne","set_eq","bag_eq","cmp_ok","has_table","has_function","has_column","has_role","has_schema","has_index","has_trigger","has_type","has_extension","can","can_ok","is_empty","isnt_empty"]);

function integer(value, min = 0, max = 10_000_000) {
  return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
}
function title(value) {
  if (typeof value !== "string") return undefined;
  const safe = value
    .replace(/\b(?:sb_secret|sb_publishable)_[A-Za-z0-9_-]{8,}\b/g, "[credential omitted]")
    .replace(/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,}\b/g, "[token omitted]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email omitted]")
    .replace(/(?:\+?\d[\d ().-]{7,}\d)/g, "[number omitted]")
    .replace(/https?:\/\/[^\s<>]+/gi, "[URL omitted]")
    .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, "[id omitted]")
    .replace(/([?&](?:token|code|state|access_token)=)[^&#\s]+/gi, "$1[redacted]")
    .replace(/(?:\/Users\/|\/home\/|[A-Z]:\\)[^\s<>]+/g, "[path omitted]")
    .replace(/[\r\n\u0000-\u001f\u007f]/g, " ").replace(/::/g, " ")
    .replace(/[^A-Za-z0-9 .,_()'/-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
  return safe || undefined;
}
function sourcePath(value, kind = "script") {
  if (typeof value !== "string" || value.includes("..") || value.startsWith("/") || value.includes("\\")) return undefined;
  const pattern = kind === "sql"
    ? /^supabase\/tests\/database\/[A-Za-z0-9_-]+\.sql$/
    : kind === "migration"
      ? /^supabase\/migrations\/\d{14}_[A-Za-z0-9_-]+\.sql$/
    : kind === "playwright"
      ? /^tests\/e2e\/[A-Za-z0-9_./-]+\.(?:spec|test)\.[cm]?[jt]sx?$/
      : /^scripts\/[A-Za-z0-9_.-]+\.mjs$/;
  return pattern.test(value) ? value : undefined;
}
function routePath(value) {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  let path;
  try { path = new URL(value, "http://127.0.0.1").pathname; } catch { return undefined; }
  path = path.replace(/\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?=\/|$)/gi, "/[id]")
    .replace(/\/[a-f0-9]{40,}(?=\/|$)/gi, "/[token]")
    .replace(/\/\d{2,}(?=\/|$)/g, "/[id]");
  return /^\/(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_]+\])(?:\/(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_]+\]))*\/?$/.test(path) ? path : undefined;
}
function category(value) { return typeof value === "string" && CATEGORIES.has(value) ? value : undefined; }
function status(value) { return ["passed","failed","skipped","not_run","blocked"].includes(value) ? value : "not_run"; }

function value(input, camel, snake) {
  return input[camel] !== undefined ? input[camel] : input[snake];
}
function validate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const out = { group: GROUPS.has(input.group) ? input.group : "other_check", status: status(input.status) };
  const name = title(input.name); if (name) out.name = name;
  const exit = integer(value(input, "exitCode", "exit_code"), 0, 255); if (exit !== undefined) out.exit_code = exit;
  const signal = value(input, "signal", "termination");
  if (["SIGABRT","SIGINT","SIGKILL","SIGTERM"].includes(signal)) out.termination = signal;
  const duration = integer(value(input, "durationMs", "duration_ms"), 0, 86_400_000); if (duration !== undefined) out.duration_ms = duration;
  for (const [camel, snake] of [["executedTests","executed_tests"],["passedTests","passed_tests"],["failedTests","failed_tests"],["skippedTests","skipped_tests"],["discoveredTests","discovered_tests"],["notStartedTests","not_started_tests"]]) {
    const count = integer(value(input, camel, snake)); if (count !== undefined) out[snake] = count;
  }
  const failureCategory = category(value(input, "failureCategory", "failure_category")); if (failureCategory) out.failure_category = failureCategory;
  const sqlstate = value(input, "sqlstate", "sqlstate");
  if (typeof sqlstate === "string" && /^[0-9A-Z]{5}$/.test(sqlstate)) out.sqlstate = sqlstate;
  const expectedRaw = value(input, "expectedHttpStatus", "expected_http_status");
  const expected = typeof expectedRaw === "number" && expectedRaw >= 100 && expectedRaw <= 599 ? expectedRaw : (expectedRaw === "2xx" || expectedRaw === "non-2xx" ? expectedRaw : undefined);
  const actual = integer(value(input, "actualHttpStatus", "actual_http_status"), 100, 599);
  if (expected !== undefined) out.expected_http_status = expected;
  if (actual !== undefined) out.actual_http_status = actual;
  const expectedValue = integer(value(input, "expectedValue", "expected_value"), -1_000_000_000, 1_000_000_000);
  const actualValue = integer(value(input, "actualValue", "actual_value"), -1_000_000_000, 1_000_000_000);
  if (expectedValue !== undefined) out.expected_value = expectedValue;
  if (actualValue !== undefined) out.actual_value = actualValue;
  const rawIds = value(input, "failedTestIds", "failed_test_ids");
  if (Array.isArray(rawIds)) {
    const ids = [...new Set(rawIds.filter((id) => typeof id === "string" && /^[A-Z][A-Z0-9_-]{1,63}$/.test(id)))].slice(0, 200);
    if (ids.length) out.failed_test_ids = ids;
  }
  const rawFiles = value(input, "sourceFiles", "source_files");
  if (Array.isArray(rawFiles)) {
    const files = [...new Set(rawFiles.map((item) => sourcePath(item, String(item).startsWith("supabase/migrations/") ? "migration" : String(item).startsWith("supabase/") ? "sql" : "script")).filter(Boolean))].slice(0, 100);
    if (files.length) out.source_files = files;
  }
  if (Array.isArray(input.failures)) {
    const failures = input.failures.slice(0, 100).flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const item = {};
      if (typeof entry.id === "string" && /^[A-Z][A-Z0-9_-]{1,63}$/.test(entry.id)) item.id = entry.id;
      const entryTitle = title(entry.title); if (entryTitle) item.title = entryTitle;
      const source = sourcePath(entry.source, String(entry.source ?? "").startsWith("supabase/migrations/") ? "migration" : String(entry.source ?? "").startsWith("supabase/") ? "sql" : String(entry.source ?? "").startsWith("scripts/") ? "script" : "playwright");
      if (source) item.source = source;
      const migration = sourcePath(entry.migration, "migration"); if (migration) item.migration = migration;
      const line = integer(entry.line, 1, 1_000_000); if (line !== undefined) item.line = line;
      const functionLine = integer(value(entry, "functionLine", "function_line"), 1, 1_000_000); if (functionLine !== undefined) item.function_line = functionLine;
      const itemCategory = category(value(entry, "category", "category")); if (itemCategory) item.category = itemCategory;
      if (typeof entry.sqlstate === "string" && /^[0-9A-Z]{5}$/.test(entry.sqlstate)) item.sqlstate = entry.sqlstate;
      const route = routePath(entry.route); if (route) item.route = route;
      if (PAGE_STATES.has(value(entry, "expectedState", "expected_state"))) item.expected_state = value(entry, "expectedState", "expected_state");
      if (PAGE_STATES.has(value(entry, "actualState", "actual_state"))) item.actual_state = value(entry, "actualState", "actual_state");
      const processErrorCategory = value(entry, "processErrorCategory", "process_error_category");
      if (["spawn_error", "permission_error", "timeout", "buffer_limit", "subprocess_error"].includes(processErrorCategory)) item.process_error_category = processErrorCategory;
      const nestedExpected = value(entry, "expectedHttpStatus", "expected_http_status");
      if (typeof nestedExpected === "number" && nestedExpected >= 100 && nestedExpected <= 599) item.expected_http_status = nestedExpected;
      else if (nestedExpected === "2xx" || nestedExpected === "non-2xx") item.expected_http_status = nestedExpected;
      const itemActual = integer(value(entry, "actualHttpStatus", "actual_http_status"), 100, 599); if (itemActual !== undefined) item.actual_http_status = itemActual;
      const nestedExpectedValue = integer(value(entry, "expectedValue", "expected_value"), -1_000_000_000, 1_000_000_000); if (nestedExpectedValue !== undefined) item.expected_value = nestedExpectedValue;
      const nestedActualValue = integer(value(entry, "actualValue", "actual_value"), -1_000_000_000, 1_000_000_000); if (nestedActualValue !== undefined) item.actual_value = nestedActualValue;
      const detail = title(entry.detail); if (detail) item.detail = detail;
      return Object.keys(item).length ? [item] : [];
    });
    if (failures.length) out.failures = failures;
  }
  if (["institution_importer","pgtap","not_run"].includes(input.substage)) out.substage = input.substage;
  if (["importer_failed","command_not_started"].includes(input.reason)) out.reason = input.reason;
  return out;
}
export function emitQaDiagnostic(input) {
  const safe = validate(input);
  if (safe) process.stdout.write(QA_DIAGNOSTIC_PREFIX + JSON.stringify(safe) + "\n");
  return safe;
}
export function parseStructuredDiagnostics(output) {
  const result = [];
  for (const line of String(output ?? "").split(/\r?\n/)) {
    if (!line.startsWith(QA_DIAGNOSTIC_PREFIX)) continue;
    try { const item = validate(JSON.parse(line.slice(QA_DIAGNOSTIC_PREFIX.length))); if (item) result.push(item); } catch {}
  }
  return result;
}

export function reportQaCheckpoint(id) {
  if (!/^(?:REST-\d{3}|NOTIFY-\d{3}|IMPORT-\d{3})$/.test(id)) throw new Error("Unexpected QA checkpoint identifier.");
  process.stdout.write("ZEVUNIO_QA_CHECKPOINT " + id + "\n");
}
export function reportQaFailure(id, failureCategory) {
  if (!/^(?:REST|NOTIFY|IMPORT)-\d{3}(?:-[A-Z][A-Z0-9_-]{1,40})?$/.test(id) || !category(failureCategory)) {
    throw new Error("Unexpected QA failure identifier or category.");
  }
  process.stdout.write("ZEVUNIO_QA_FAILURE " + id + " " + failureCategory + "\n");
}
function checkpointIds(group) {
  const config = CHECKPOINTS[group];
  return config ? Array.from({ length: config.total }, (_, index) => config.prefix + "-" + String(index + 1).padStart(3, "0")) : [];
}
function failureInfo(output, exitCode, signal) {
  const value = String(output ?? "");
  const sqlstate = value.match(/\bSQLSTATE(?:\s*[:=]\s*|\s+)([0-9A-Z]{5})\b/i)?.[1]?.toUpperCase()
    ?? value.match(/\b(?:ERROR|FATAL|PANIC):\s*([0-9A-Z]{5}):/i)?.[1]?.toUpperCase();
  if (sqlstate === "57014") return { failureCategory: "timeout", sqlstate };
  if (sqlstate === "42501") return { failureCategory: "permission_denied", sqlstate };
  if (sqlstate === "23505") return { failureCategory: "unique_violation", sqlstate };
  if (sqlstate) return { failureCategory: "database_error", sqlstate };
  if (/QA_DATABASE_ERROR/.test(value)) return { failureCategory: "database_error" };
  const http = value.match(/QA_HTTP expected=(2xx|non-2xx) actual=(\d{3})/);
  if (http) return { failureCategory: "assertion_mismatch", expectedHttpStatus: http[1], actualHttpStatus: Number(http[2]) };
  const statusPair = value.match(/expected(?:\s+HTTP)?\s*[:=]?\s*(\d{3})[\s\S]{0,30}?(?:actual|received)\s*[:=]?\s*(\d{3})/i);
  if (statusPair) return { failureCategory: "assertion_mismatch", expectedHttpStatus: Number(statusPair[1]), actualHttpStatus: Number(statusPair[2]) };
  if (/^\s*not\s+ok\s+\d+\b/m.test(value)) return { failureCategory: "assertion_mismatch" };
  if (/TimeoutError|timed? out|statement timeout|deadline exceeded/i.test(value) || signal === "SIGTERM") return { failureCategory: "timeout" };
  if (/net::ERR_[A-Z_]+|navigation.*failed|failed to navigate/i.test(value)) return { failureCategory: "navigation_error" };
  if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|fetch failed/i.test(value)) return { failureCategory: "network_error" };
  if (/\b(?:ENOENT|EACCES|EPERM)\b|spawn .* failed/i.test(value)) return { failureCategory: "subprocess_error" };
  return { failureCategory: exitCode !== 0 ? "test_failure" : "unknown_failure" };
}
function checkpointSource(group, id) {
  const config = CHECKPOINTS[group];
  if (!config) return undefined;
  const path = sourcePath(config.source);
  let line;
  const fullPath = resolve(process.cwd(), config.source);
  if (existsSync(fullPath)) {
    const lines = readFileSync(fullPath, "utf8").split(/\r?\n/);
    const index = lines.findIndex((item) => item.includes('reportQaCheckpoint("' + id + '")'));
    if (index >= 0) line = index + 1;
  }
  return { source: path, line };
}
export function parseCheckpointResults(group, output, exitCode, signal) {
  const expected = checkpointIds(group);
  const observed = [...new Set([...String(output ?? "").matchAll(/ZEVUNIO_QA_CHECKPOINT\s+([A-Z]+-\d{3})/g)].map((item) => item[1]).filter((id) => expected.includes(id)))];
  const prefix = CHECKPOINTS[group]?.prefix;
  const explicitFailure = [...String(output ?? "").matchAll(/ZEVUNIO_QA_FAILURE\s+((?:REST|NOTIFY|IMPORT)-\d{3}(?:-[A-Z][A-Z0-9_-]{1,40})?)\s+([a-z_]+)/g)]
    .map((match) => ({ id: match[1], failureCategory: category(match[2]) }))
    .find((item) => item.id.startsWith(prefix + "-") && item.failureCategory);
  const failedRun = exitCode !== 0 || Boolean(signal) || observed.length !== expected.length || Boolean(explicitFailure);
  const missing = expected.find((id) => !observed.includes(id));
  const failedCheckpoint = Boolean(explicitFailure || missing);
  const info = failureInfo(output, exitCode, signal);
  const failedId = failedRun ? (explicitFailure?.id ?? missing ?? CHECKPOINTS[group].prefix + "-FINALIZE") : undefined;
  const sourceCheckpoint = explicitFailure?.id.match(/^(?:REST|NOTIFY|IMPORT)-\d{3}/)?.[0] ?? missing ?? expected.at(-1);
  const source = failedRun ? checkpointSource(group, sourceCheckpoint) : undefined;
  return validate({
    group, status: failedRun ? "failed" : "passed", exitCode, signal,
    discoveredTests: expected.length,
    executedTests: observed.length + (failedCheckpoint ? 1 : 0),
    passedTests: observed.length,
    failedTests: failedCheckpoint ? 1 : 0,
    skippedTests: 0,
    notStartedTests: Math.max(0, expected.length - observed.length - (failedCheckpoint ? 1 : 0)),
    failedTestIds: failedId ? [failedId] : [],
    failureCategory: failedRun ? (explicitFailure?.failureCategory ?? info.failureCategory) : undefined,
    sqlstate: failedRun ? info.sqlstate : undefined,
    expectedHttpStatus: failedRun ? info.expectedHttpStatus : undefined,
    actualHttpStatus: failedRun ? info.actualHttpStatus : undefined,
    sourceFiles: source?.source ? [source.source] : [],
    failures: failedRun && failedId ? [{ id: failedId, source: source?.source, line: source?.line, category: explicitFailure?.failureCategory ?? info.failureCategory, sqlstate: info.sqlstate, expectedHttpStatus: info.expectedHttpStatus, actualHttpStatus: info.actualHttpStatus }] : [],
  });
}
export function mapPgTapAssertionLines(sqlSource) {
  const lines = [];
  const pattern = /^\s*select\s+(?:(?:pg_temp|extensions)\.)?([a-z][a-z0-9_]*)\s*\(/gim;
  const source = String(sqlSource ?? "");
  for (const match of source.matchAll(pattern)) {
    const fn = match[1].toLowerCase();
    if (SQL_ASSERTIONS.has(fn)) lines.push(source.slice(0, match.index).split(/\r?\n/).length);
  }
  return lines;
}
function subprocessErrorCategory(code) {
  if (code === "ENOENT") return "spawn_error";
  if (code === "EACCES" || code === "EPERM") return "permission_error";
  if (code === "ETIMEDOUT") return "timeout";
  if (code === "ENOBUFS") return "buffer_limit";
  return typeof code === "string" && /^[A-Z][A-Z0-9_]{1,31}$/.test(code) ? "subprocess_error" : undefined;
}
export function parsePgTapResult({ sourceFile, sqlSource, output, exitCode, signal, processErrorCode }) {
  const source = sourcePath(sourceFile, "sql");
  const text = String(output ?? "");
  const lines = mapPgTapAssertionLines(sqlSource);
  const planned = Number(sqlSource?.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0);
  const okIds = [...text.matchAll(/^\s*ok\s+(\d+)\b/gim)].map((match) => Number(match[1]));
  const notOkIds = [...text.matchAll(/^\s*not\s+ok\s+(\d+)\b/gim)].map((match) => Number(match[1]));
  const observedPlan = [...text.matchAll(/^\s*1\.\.(\d+)\s*$/gim)].map((match) => Number(match[1])).at(-1);
  const executedTests = okIds.length + notOkIds.length;
  const hasCompleteTapOutput = planned > 0 && observedPlan === planned && executedTests === planned;
  const assertionFailure = notOkIds.length > 0;
  const failedRun = exitCode !== 0 || Boolean(signal) || !hasCompleteTapOutput || assertionFailure;
  const info = failureInfo(text, exitCode, signal);
  const failureCategory = failedRun
    ? assertionFailure ? "assertion_mismatch"
      : exitCode !== 0 || signal ? info.failureCategory ?? "subprocess_error"
        : "setup_error"
    : undefined;
  const actualValueMatch = notOkIds.length === 1 ? text.match(/^\s*#\s*have:\s*(-?\d+)\s*$/im) : undefined;
  const expectedValueMatch = notOkIds.length === 1 ? text.match(/^\s*#\s*want:\s*(-?\d+)\s*$/im) : undefined;
  const actualValue = actualValueMatch ? Number(actualValueMatch[1]) : undefined;
  const expectedValue = expectedValueMatch ? Number(expectedValueMatch[1]) : undefined;
  const ids = notOkIds.map((id) => "PGTAP-" + basename(source ?? "unknown.sql", ".sql").toUpperCase().replace(/[^A-Z0-9]+/g, "_") + "-" + String(id).padStart(3, "0"));
  const failures = notOkIds.map((id, index) => ({ id: ids[index], source, line: lines[id - 1], category: info.failureCategory ?? "assertion_mismatch", sqlstate: info.sqlstate, expectedValue, actualValue }));
  const interruptedLine = Number(text.match(/\bpsql:<stdin>:(\d+):\s*(?:ERROR|FATAL|PANIC):/i)?.[1]
    ?? text.match(/\bstdin:(\d+):\s*(?:ERROR|FATAL|PANIC):/i)?.[1]);
  const errorCategory = subprocessErrorCategory(processErrorCode);
  if (failedRun && !assertionFailure && (exitCode !== 0 || signal || processErrorCode || !hasCompleteTapOutput)) {
    const id = "PGTAP-" + basename(source ?? "unknown.sql", ".sql").toUpperCase().replace(/[^A-Z0-9]+/g, "_") + "-INTERRUPTED";
    failures.push({ id, source, line: Number.isInteger(interruptedLine) && interruptedLine > 0 ? interruptedLine : lines[executedTests],
      category: info.failureCategory ?? (errorCategory ? "subprocess_error" : "setup_error"), sqlstate: info.sqlstate,
      processErrorCategory: errorCategory });
  }
  return validate({
    group: "database_pgtap", substage: "pgtap", name: source ? basename(source) : "pgTAP SQL file",
    status: failedRun ? "failed" : "passed", exitCode, signal,
    discoveredTests: planned || okIds.length + notOkIds.length,
    executedTests, passedTests: failedRun ? Math.max(0, executedTests - notOkIds.length) : executedTests,
    failedTests: notOkIds.length,
    skippedTests: 0,
    notStartedTests: Math.max(0, planned - executedTests),
    failedTestIds: ids, failureCategory: errorCategory ? "subprocess_error" : failureCategory, sqlstate: info.sqlstate,
    sourceFiles: source ? [source] : [], failures,
  });
}
export function aggregatePgTapDiagnostics(records, expectedFiles, expectedAssertions) {
  const items = Array.isArray(records) ? records : [];
  let executedAssertions = 0;
  let passedAssertions = 0;
  let failedAssertions = 0;
  let validRecords = items.length > 0;

  for (const item of items) {
    const diagnostic = item?.diagnostic;
    const counts = [diagnostic?.discovered_tests, diagnostic?.executed_tests, diagnostic?.passed_tests,
      diagnostic?.failed_tests, diagnostic?.skipped_tests];
    if (!counts.every((count) => Number.isSafeInteger(count) && count >= 0)) {
      validRecords = false;
      continue;
    }
    executedAssertions += diagnostic.executed_tests;
    passedAssertions += diagnostic.passed_tests;
    failedAssertions += diagnostic.failed_tests;
    if (item.processStatus !== 0 || item.processError === true || diagnostic.status !== "passed"
      || diagnostic.executed_tests !== diagnostic.discovered_tests
      || diagnostic.passed_tests !== diagnostic.executed_tests || diagnostic.failed_tests !== 0
      || diagnostic.skipped_tests !== 0) validRecords = false;
  }

  const validInventory = Number.isSafeInteger(expectedFiles) && expectedFiles > 0
    && items.length === expectedFiles && Number.isSafeInteger(expectedAssertions) && expectedAssertions > 0;
  const validTotals = executedAssertions === expectedAssertions
    && passedAssertions === expectedAssertions && failedAssertions === 0;
  return {
    status: validInventory && validRecords && validTotals ? "passed" : "failed",
    fileCount: items.length,
    executedAssertions,
    passedAssertions,
    failedAssertions,
  };
}
const RECOVERY_STAGES = new Set(["BACKUP-CONFIGURATION","BACKUP-SOURCE_INTEGRITY","BACKUP-PRIVATE_OUTPUT","BACKUP-DATABASE_DUMP","BACKUP-STORAGE_SNAPSHOT","BACKUP-METADATA_LEDGER","BACKUP-ARTIFACT_ENCRYPTION","BACKUP-ARTIFACT_AUTHENTICATION","BACKUP-DATABASE_ARCHIVE_VALIDATION","BACKUP-STORAGE_ARCHIVE_VALIDATION","BACKUP-MANIFEST_VERIFICATION","RESTORE-CONFIGURATION","RESTORE-MANIFEST_SELECTION","RESTORE-ARTIFACT_AUTHENTICATION","RESTORE-DATABASE_RESTORE","RESTORE-DATABASE_ADMIN_IDENTITY","RESTORE-DATABASE_CREATE","RESTORE-DATABASE_IMPORT","RESTORE-DATABASE_VALIDATE","RESTORE-DATABASE_CLEANUP","RESTORE-STORAGE_ARCHIVE_VALIDATION","RESTORE-STORAGE_RESTORE","RESTORE-TOMBSTONE_REPLAY"]);
export function safeRecoveryFailureStage(output, operation) {
  if (!["BACKUP","RESTORE"].includes(operation)) return undefined;
  for (const line of String(output ?? "").split(/\r?\n/)) {
    const code = line.match(/^ZEVUNIO_RECOVERY_STAGE ([A-Z_-]+)$/)?.[1];
    if (code?.startsWith(`${operation}-`) && RECOVERY_STAGES.has(code)) return code;
  }
  return undefined;
}
const RECOVERY_DB_REASONS = new Set(["DB-AUTHENTICATION_OR_ROLE","DB-PERMISSION","DB-EXTENSION","DB-DUPLICATE","DB-CONSTRAINT","DB-MISSING_OBJECT","DB-CONNECTION","DB-ARCHIVE","DB-UNKNOWN"]);
export function safeRecoveryDatabaseReason(output) {
  for (const line of String(output ?? "").split(/\r?\n/)) {
    const code = line.match(/^ZEVUNIO_RECOVERY_DB_REASON ([A-Z_-]+)$/)?.[1];
    if (RECOVERY_DB_REASONS.has(code)) return code;
  }
  return undefined;
}
export function safeRecoveryDatabaseDetail(output) {
  const allowedOperations = new Set(["data-copy", "constraint-create", "table-create", "index-create"]);
  for (const line of String(output ?? "").split(/\r?\n/)) {
    const match = line.match(/^ZEVUNIO_RECOVERY_DB_DETAIL(?: (.*))?$/);
    if (!match) continue;
    const values = Object.create(null);
    for (const field of (match[1] ?? "").split(/\s+/).filter(Boolean)) {
      const pair = field.match(/^(SQLSTATE|TABLE|CONSTRAINT|OPERATION)=([A-Za-z0-9_.$-]{1,140})$/);
      if (!pair || Object.hasOwn(values, pair[1])) { values.invalid = true; break; }
      values[pair[1]] = pair[2];
    }
    if (values.invalid) continue;
    const tableParts = values.TABLE?.split(".");
    if (values.SQLSTATE && !/^[0-9A-Z]{5}$/.test(values.SQLSTATE)) continue;
    if (tableParts && (tableParts.length > 2 || tableParts.some((part) => !/^[A-Za-z_][A-Za-z0-9_$]{0,62}$/.test(part)))) continue;
    if (values.CONSTRAINT && !/^[A-Za-z_][A-Za-z0-9_$]{0,62}$/.test(values.CONSTRAINT)) continue;
    if (values.OPERATION && !allowedOperations.has(values.OPERATION)) continue;
    if (Object.keys(values).length === 0) continue;
    return {
      ...(values.SQLSTATE ? { sqlstate: values.SQLSTATE } : {}),
      ...(values.TABLE ? { table: values.TABLE } : {}),
      ...(values.CONSTRAINT ? { constraint: values.CONSTRAINT } : {}),
      ...(values.OPERATION ? { operation: values.OPERATION } : {}),
    };
  }
  return undefined;
}
export function parseSafeFailure(output, { exitCode, signal } = {}) {
  const info = failureInfo(output, exitCode ?? 1, signal);
  return validate({ group: "other_check", status: "failed", exitCode, signal, failureCategory: info.failureCategory, sqlstate: info.sqlstate, expectedHttpStatus: info.expectedHttpStatus, actualHttpStatus: info.actualHttpStatus });
}
function parseLintResults(output) {
  const text = String(output ?? "");
  let lintResult;
  try {
    lintResult = JSON.parse(text.trim());
  } catch {
    lintResult = firstJsonObject(text);
  }
  const lintResults = [];
  const pending = [lintResult];
  const visited = new Set();
  while (pending.length && visited.size < 500) {
    const item = pending.shift();
    if (!item || typeof item !== "object" || visited.has(item)) continue;
    visited.add(item);
    if (!Array.isArray(item) && Array.isArray(item.issues) && typeof item.function === "string") lintResults.push(item);
    if (Array.isArray(item)) pending.push(...item.slice(0, 100));
    else {
      for (const nested of Object.values(item)) {
        if (nested && typeof nested === "object") pending.push(nested);
        else if (typeof nested === "string" && /^[\s]*[\[{]/.test(nested)) {
          try { pending.push(JSON.parse(nested)); } catch {}
        }
      }
    }
  }
  return lintResults;
}
function parseLintCategory(sqlstate) {
  return sqlstate === "42702" ? "ambiguous_identifier"
    : sqlstate === "42601" ? "syntax_error"
      : sqlstate === "42703" ? "undefined_column"
        : sqlstate === "42883" ? "undefined_function"
          : sqlstate === "42P01" ? "undefined_table"
            : sqlstate === "42501" ? "permission_denied"
              : sqlstate ? "database_error" : "sql_lint_error";
}
function latestRoutineDefinition(routine, migrationSources) {
  if (typeof routine !== "string" || !Array.isArray(migrationSources)) return undefined;
  const escaped = routine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp("^[\\t ]*create\\s+or\\s+replace\\s+function\\s+" + escaped + "\\s*\\(", "gim");
  let latest;
  for (const candidate of migrationSources) {
    const migration = sourcePath(candidate?.path, "migration");
    if (!migration || typeof candidate?.content !== "string") continue;
    const definitions = [...candidate.content.matchAll(pattern)];
    if (definitions.length) latest = { migration, functionLine: candidate.content.slice(0, definitions.at(-1).index).split(/\r?\n/).length };
  }
  return latest;
}
export function safeDatabaseLintDiagnostics(output, migrationSources = []) {
  const text = String(output ?? "");
  const errors = parseLintResults(text).flatMap((result) => result.issues
    .filter((issue) => issue && typeof issue === "object" && issue.level === "error")
    .map((issue) => ({ result, issue })));
  const findings = errors.slice(0, 100).map(({ result, issue }, index) => {
    const routine = result.function.match(/\b((?:public|private)\.[A-Za-z_][A-Za-z0-9_$]*)\s*\(/i)?.[1]
      ?? result.function.match(/\b((?:public|private)\.[A-Za-z_][A-Za-z0-9_$]*)\b/i)?.[1];
    const rawLine = issue.statement?.lineNumber;
    const line = typeof rawLine === "string" && /^\d{1,7}$/.test(rawLine) ? Number(rawLine) : rawLine;
    const rawState = issue.sqlState ?? issue.sqlstate;
    const sqlstate = typeof rawState === "string" && /^[0-9A-Z]{5}$/.test(rawState) ? rawState : undefined;
    const definition = latestRoutineDefinition(routine, migrationSources);
    return { id: "DBLINT-" + String(index + 1).padStart(3, "0"), ...(routine ? { routine } : {}),
      ...(definition?.migration ? { migration: definition.migration } : {}),
      ...(Number.isInteger(line) && line > 0 && line <= 1_000_000 ? { line } : {}),
      ...(definition?.functionLine ? { functionLine: definition.functionLine } : {}),
      ...(sqlstate ? { sqlstate } : {}), category: parseLintCategory(sqlstate) };
  });
  if (findings.length) return findings;
  const sqlstate = text.match(/\b(?:SQLSTATE(?:\s+code)?\s*[:=]?|ERROR\s*:?\s*)([0-9A-Z]{5})\b/i)?.[1]?.toUpperCase();
  const migration = text.match(/\b(202\d{10,}_[A-Za-z0-9_-]+\.sql)\b/i)?.[1];
  const routine = text.match(/\b(?:function|procedure|routine)\s+["']?((?:public|private)\.[A-Za-z_][A-Za-z0-9_$]*)["']?\s*\(/i)?.[1]
    ?? text.match(/\b((?:public|private)\.[A-Za-z_][A-Za-z0-9_$]*)\s*\(/i)?.[1];
  const line = Number(text.match(/\b(?:at\s+)?line\s*[:=]?\s*(\d+)\b/i)?.[1]);
  const definition = latestRoutineDefinition(routine, migrationSources);
  return [{ id: "DBLINT-001", ...(migration ? { migration: "supabase/migrations/" + migration } : definition?.migration ? { migration: definition.migration } : {}),
    ...(routine ? { routine } : {}), ...(Number.isInteger(line) && line > 0 && line <= 1_000_000 ? { line } : {}),
    ...(definition?.functionLine ? { functionLine: definition.functionLine } : {}), ...(sqlstate ? { sqlstate } : {}),
    category: sqlstate ? parseLintCategory(sqlstate) : /\b(?:ERROR|FATAL):/i.test(text) ? "sql_lint_error" : "diagnostic_unavailable" }];
}
export function safeDatabaseLintDiagnostic(output, migrationSources = []) {
  return safeDatabaseLintDiagnostics(output, migrationSources)[0] ?? { category: "diagnostic_unavailable" };
}
function firstJsonObject(text) {
  const start = text.indexOf("{");
  if (start < 0) return undefined;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) {
        try { return JSON.parse(text.slice(start, index + 1)); } catch { return undefined; }
      }
    }
  }
  return undefined;
}
export function safeNpmAuditDiagnostic(output) {
  const text = String(output ?? "");
  const report = firstJsonObject(text);
  if (report?.error) {
    const code = typeof report.error.code === "string" && /^[A-Z0-9_-]{2,40}$/.test(report.error.code) ? report.error.code : undefined;
    return { kind: "audit_service_error", ...(code ? { code } : {}), category: "tool_error" };
  }
  if (report?.vulnerabilities && typeof report.vulnerabilities === "object") {
    const items = Object.entries(report.vulnerabilities).flatMap(([name, value]) => {
      if (!value || typeof value !== "object") return [];
      const safeName = /^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name) ? name : "package name omitted";
      const severity = ["critical", "high", "moderate", "low", "info"].includes(value.severity) ? value.severity : "unknown";
      const range = typeof value.range === "string" && /^[A-Za-z0-9.*<>=~^|, -]{1,100}$/.test(value.range) ? value.range : "range unavailable";
      const advisories = [...new Set((value.via ?? []).flatMap((entry) => {
        const source = typeof entry === "string" ? entry : `${entry?.title ?? ""} ${entry?.url ?? ""}`;
        return source.match(/(?:GHSA-[A-Za-z0-9-]{8,}|CVE-\d{4}-\d{4,})/gi) ?? [];
      }))].slice(0, 10);
      return [{ name: safeName, severity, range, advisories }];
    });
    const total = report.metadata?.vulnerabilities?.total;
    return { kind: "vulnerability_report", total: Number.isInteger(total) && total >= 0 ? total : items.length, items };
  }
  const networkCode = text.match(/\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ECONNABORTED)\b/)?.[1];
  return networkCode
    ? { kind: "registry_unavailable", code: networkCode, category: "network_error" }
    : { kind: "audit_result_unavailable", category: "tool_error" };
}
export function parseNodeTestSummary(output) {
  const text = String(output ?? "");
  const read = (key) => { const match = text.match(new RegExp("(?:^|\\n)\\s*#\\s*" + key + "\\s+(\\d+)(?:\\s|$)", "i")); return match ? Number(match[1]) : undefined; };
  const tests = read("tests");
  if (tests === undefined) return undefined;
  const skipped = read("skipped") ?? 0;
  const failures = [];
  for (const match of text.matchAll(/^\s*not ok\s+(\d+)(?:\s+-\s+([^\r\n]*))?/gim)) {
    const idNumber = Number(match[1]);
    const titleText = title(match[2]);
    const start = match.index + match[0].length;
    const next = text.indexOf("\nnot ok ", start);
    const section = text.slice(start, next < 0 ? undefined : next);
    const sourceMatch = section.match(/(?:^|[\s(/])((?:scripts\/)[A-Za-z0-9_.-]+\.mjs):(\d+)(?::\d+)?/m);
    failures.push({ id: "NODE-" + String(idNumber).padStart(3, "0"), title: titleText, source: sourceMatch?.[1], line: sourceMatch ? Number(sourceMatch[2]) : undefined, category: "assertion_mismatch" });
  }
  return { discoveredTests: tests, executedTests: Math.max(0, tests - skipped), passedTests: read("pass") ?? 0, failedTests: read("fail") ?? 0, skippedTests: skipped, failures };
}
function safePlaywrightCategory(row) {
  return category(row.category) ?? "test_failure";
}
export function sanitizePlaywrightReport(input) {
  if (!input || typeof input !== "object") return undefined;
  const discovered = integer(value(input, "discoveredTests", "discovered_tests"), 0, 100_000) ?? 0;
  const hasTestRows = Array.isArray(input.tests);
  const raw = hasTestRows
    ? input.tests.filter((row) => row && typeof row === "object" && row.status === "failed").slice(0, discovered)
    : Array.isArray(input.failures) ? input.failures.slice(0, discovered) : [];
  const failures = [];
  for (let index = 0; index < raw.length; index += 1) {
    const row = raw[index];
    if (!row || typeof row !== "object") continue;
    const item = { category: safePlaywrightCategory(row) };
    const id = typeof row.id === "string" && /^PLAYWRIGHT-[0-9]{3,6}$/.test(row.id)
      ? row.id : "PLAYWRIGHT-" + String(index + 1).padStart(3, "0");
    item.id = id;
    const safeTitle = title(row.title); if (safeTitle) item.title = safeTitle;
    const source = sourcePath(row.source, "playwright"); if (source) item.source = source;
    const line = integer(row.line, 1, 1_000_000); if (line !== undefined) item.line = line;
    const route = routePath(row.route); if (route) item.route = route;
    if (PAGE_STATES.has(value(row, "expectedState", "expected_state"))) item.expected_state = value(row, "expectedState", "expected_state");
    if (PAGE_STATES.has(value(row, "actualState", "actual_state"))) item.actual_state = value(row, "actualState", "actual_state");
    const detail = title(row.detail); if (detail) item.detail = detail;
    failures.push(item);
  }
  const passed = integer(value(input, "passedTests", "passed_tests"), 0, discovered) ?? 0;
  const failed = integer(value(input, "failedTests", "failed_tests"), 0, discovered) ?? failures.length;
  const skipped = integer(value(input, "skippedTests", "skipped_tests"), 0, discovered) ?? 0;
  const notStarted = integer(value(input, "notStartedTests", "not_started_tests"), 0, discovered) ?? Math.max(0, discovered - passed - failed - skipped);
  return validate({ group: "playwright", status: failed ? "failed" : "passed", discoveredTests: discovered, executedTests: passed + failed, passedTests: passed, failedTests: failed, skippedTests: skipped, notStartedTests: notStarted, failures });
}
export function reconcilePlaywrightProcessResult(input, processResult = {}) {
  const report = sanitizePlaywrightReport(input);
  if (!report) return undefined;
  const processPassed = processResult.passed === true;
  const processFailure = processResult.failureDetails;
  const failed = !processPassed || report.status !== "passed";
  return validate({
    ...report,
    status: failed ? "failed" : "passed",
    exitCode: processPassed ? 0 : (Number.isInteger(processResult.exitCode) ? processResult.exitCode : 1),
    failureCategory: report.failure_category ?? processFailure?.failure_category ?? (failed ? "test_failure" : undefined),
  });
}
export function summarizeQaChecks(input) {
  const rows = Array.isArray(input) ? input.map(validate).filter(Boolean).filter((item) => !item.substage) : [];
  return {
    checks: rows.length,
    passed: rows.filter((item) => item.status === "passed").length,
    failed: rows.filter((item) => item.status === "failed").length,
    not_run: rows.filter((item) => item.status === "not_run").length,
  };
}
export function renderQaSummary(input) {
  const checks = Array.isArray(input?.checks) ? input.checks.map(validate).filter(Boolean) : [];
  const totals = summarizeQaChecks(checks);
  const lines = [
    "## Zevunio hosted QA diagnostics", "",
    `Check groups: ${totals.passed}/${totals.checks} passed, ${totals.failed} failed, ${totals.not_run} not run.`, "",
    "| Check | Status | Discovered | Executed | Passed | Failed | Skipped | Not started | Failed IDs | Failure category | Duration |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |",
  ];
  for (const item of checks) {
    const count = (key) => item[key] === undefined ? "—" : String(item[key]);
    const ids = item.failed_test_ids?.join(", ") ?? item.failures?.map((f) => f.id).filter(Boolean).join(", ") ?? "—";
    lines.push("| " + (item.name ?? item.group) + " | " + item.status + " | " + count("discovered_tests") + " | " + count("executed_tests") + " | " + count("passed_tests") + " | " + count("failed_tests") + " | " + count("skipped_tests") + " | " + count("not_started_tests") + " | " + (title(ids) ?? "—") + " | " + (item.failure_category ?? "—") + " | " + (item.duration_ms ?? "—") + " ms |");
    for (const failure of item.failures ?? []) {
      const fields = [failure.id, failure.source, failure.line ? "line " + failure.line : undefined, failure.category, failure.sqlstate ? "SQLSTATE " + failure.sqlstate : undefined,
        failure.migration, failure.function_line ? "function line " + failure.function_line : undefined,
        failure.route, failure.expected_state ? "expected state " + failure.expected_state : undefined,
        failure.actual_state ? "actual state " + failure.actual_state : undefined,
        failure.process_error_category ? "process error " + failure.process_error_category : undefined,
        failure.expected_http_status !== undefined ? "expected HTTP " + failure.expected_http_status : undefined,
        failure.actual_http_status !== undefined ? "actual HTTP " + failure.actual_http_status : undefined,
        failure.expected_value !== undefined ? "expected value " + failure.expected_value : undefined,
        failure.actual_value !== undefined ? "actual value " + failure.actual_value : undefined, failure.detail].filter(Boolean);
      lines.push("  - " + (title(fields.join(" · ")) ?? "Failure details omitted"));
    }
  }
  lines.push("", "Only allowlisted diagnostic fields are included. Raw process output and browser artifacts are not included.", "");
  return lines.join("\n");
}
