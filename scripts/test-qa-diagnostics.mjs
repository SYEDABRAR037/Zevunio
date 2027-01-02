import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  aggregatePgTapDiagnostics,
  mapPgTapAssertionLines,
  parseCheckpointResults,
  parseNodeTestSummary,
  parsePgTapResult,
  parseSafeFailure,
  parseStructuredDiagnostics,
  reconcilePlaywrightProcessResult,
  renderQaSummary,
  safeDatabaseLintDiagnostic,
  safeDatabaseLintDiagnostics,
  safeNpmAuditDiagnostic,
  safeRecoveryFailureStage,
  safeRecoveryDatabaseReason,
  safeRecoveryDatabaseDetail,
  sanitizePlaywrightReport,
  summarizeQaChecks,
} from "./qa-diagnostics.mjs";
import { safeFailureDetail } from "./qa-playwright-reporter.mjs";

test("pgTAP failures include executed count, failing assertion IDs, SQLSTATE, file, and tracked line", () => {
  const sql = "begin;\nselect plan(2);\nselect ok(true, 'first');\nselect is(1, 2, 'second');\nselect * from finish();\nrollback;";
  const result = parsePgTapResult({
    sourceFile: "supabase/tests/database/security_policies_test.sql",
    sqlSource: sql,
    output: "1..2\nok 1 - first\nnot ok 2 - second\n# have: 4\n# want: 5\n# Looks like you failed 1 test of 2\nSQLSTATE: 42501",
    exitCode: 1,
  });
  assert.equal(result.status, "failed");
  assert.equal(result.discovered_tests, 2);
  assert.equal(result.executed_tests, 2);
  assert.equal(result.passed_tests, 1);
  assert.equal(result.failed_tests, 1);
  assert.equal(result.not_started_tests, 0);
  assert.deepEqual(result.failed_test_ids, ["PGTAP-SECURITY_POLICIES_TEST-002"]);
  assert.equal(result.sqlstate, "42501");
  assert.equal(result.failures[0].source, "supabase/tests/database/security_policies_test.sql");
  assert.equal(result.failures[0].line, 4);
  assert.equal(result.failures[0].actual_value, 4);
  assert.equal(result.failures[0].expected_value, 5);
});

test("importer failure identifies the next stable check and records pgTAP as not run", () => {
  const importer = parseCheckpointResults("institution_importer", "ZEVUNIO_QA_CHECKPOINT IMPORT-001\n", 1);
  assert.equal(importer.status, "failed");
  assert.deepEqual(importer.failed_test_ids, ["IMPORT-002"]);
  assert.equal(importer.discovered_tests, 3);
  assert.equal(importer.executed_tests, 2);
  assert.equal(importer.failed_tests, 1);
  assert.equal(importer.not_started_tests, 1);
  const stream = [
    "ZEVUNIO_QA_DIAG " + JSON.stringify(importer),
    "ZEVUNIO_QA_DIAG " + JSON.stringify({ group: "database_pgtap", substage: "not_run", status: "not_run", executedTests: 0, reason: "importer_failed" }),
  ].join("\n");
  const parsed = parseStructuredDiagnostics(stream);
  assert.equal(parsed[0].executed_tests, 2);
  assert.deepEqual(parsed[0].failed_test_ids, ["IMPORT-002"]);
  assert.equal(parsed[0].failure_category, "test_failure");
  assert.equal(parsed[1].status, "not_run");
  assert.equal(parsed[1].substage, "not_run");
  assert.equal(parsed[1].reason, "importer_failed");
});

test("REST assertion failures include only safe HTTP expectation and actual status", () => {
  const result = parseCheckpointResults("rest_storage", "ZEVUNIO_QA_CHECKPOINT REST-001\nQA_HTTP expected=non-2xx actual=200", 1);
  assert.equal(result.status, "failed");
  assert.deepEqual(result.failed_test_ids, ["REST-002"]);
  assert.equal(result.discovered_tests, 46);
  assert.equal(result.executed_tests, 2);
  assert.equal(result.failed_tests, 1);
  assert.equal(result.not_started_tests, 44);
  assert.equal(result.expected_http_status, "non-2xx");
  assert.equal(result.actual_http_status, 200);
});

test("REST setup failure is separated from the first authorization assertion", () => {
  const result = parseCheckpointResults("rest_storage", "ZEVUNIO_QA_FAILURE REST-001-STATUS setup_error", 1);
  assert.deepEqual(result.failed_test_ids, ["REST-001-STATUS"]);
  assert.equal(result.failure_category, "setup_error");
  assert.equal(result.discovered_tests, 46);
  assert.equal(result.executed_tests, 1);
  assert.equal(result.passed_tests, 0);
  assert.equal(result.failed_tests, 1);
  assert.equal(result.not_started_tests, 45);
});

test("notification failures report the exact checkpoint and completed count", () => {
  const result = parseCheckpointResults("notifications", "ZEVUNIO_QA_CHECKPOINT NOTIFY-001\nZEVUNIO_QA_CHECKPOINT NOTIFY-002\nSQLSTATE 57014", 1);
  assert.equal(result.discovered_tests, 5);
  assert.equal(result.executed_tests, 3);
  assert.equal(result.passed_tests, 2);
  assert.equal(result.failed_tests, 1);
  assert.equal(result.not_started_tests, 2);
  assert.deepEqual(result.failed_test_ids, ["NOTIFY-003"]);
  assert.equal(result.failure_category, "timeout");
  assert.equal(result.sqlstate, "57014");
});

test("failure during post-check cleanup remains a hard failure with a finalization identifier", () => {
  const complete = Array.from({ length: 5 }, (_, index) => "ZEVUNIO_QA_CHECKPOINT NOTIFY-" + String(index + 1).padStart(3, "0")).join("\n");
  const result = parseCheckpointResults("notifications", complete, 1);
  assert.equal(result.status, "failed");
  assert.deepEqual(result.failed_test_ids, ["NOTIFY-FINALIZE"]);
  assert.equal(result.discovered_tests, 5);
  assert.equal(result.executed_tests, 5);
  assert.equal(result.failed_tests, 0);
  assert.equal(result.not_started_tests, 0);
});

test("Playwright report distinguishes discovered, passed, failed, skipped, and not-started tests", () => {
  const report = sanitizePlaywrightReport({
    discoveredTests: 6, passedTests: 2, failedTests: 1, skippedTests: 1, notStartedTests: 2,
    tests: [{ status: "failed", title: "registration case", source: "tests/e2e/auth.spec.ts", line: 41, category: "timeout" }],
  });
  assert.equal(report.discovered_tests, 6);
  assert.equal(report.executed_tests, 3);
  assert.equal(report.passed_tests, 2);
  assert.equal(report.failed_tests, 1);
  assert.equal(report.skipped_tests, 1);
  assert.equal(report.not_started_tests, 2);
  assert.equal(report.failures[0].source, "tests/e2e/auth.spec.ts");
  assert.equal(report.failures[0].line, 41);
  assert.equal(report.failures[0].category, "timeout");
  assert.match(report.failures[0].id, /^PLAYWRIGHT-\d{3}$/);
  const diskRoundTrip = sanitizePlaywrightReport(JSON.parse(JSON.stringify(report)));
  assert.equal(diskRoundTrip.discovered_tests, 6);
  assert.equal(diskRoundTrip.not_started_tests, 2);
  assert.deepEqual(diskRoundTrip.failures, report.failures);
});

test("Playwright reporter success cannot override a failed subprocess", () => {
  const reporter = sanitizePlaywrightReport({ discoveredTests: 2, passedTests: 2, failedTests: 0, skippedTests: 0, notStartedTests: 0, tests: [] });
  const result = reconcilePlaywrightProcessResult(reporter, {
    passed: false,
    exitCode: 1,
    failureDetails: parseSafeFailure("spawn failed: ENOENT", { exitCode: 1 }),
  });
  assert.equal(result.status, "failed");
  assert.equal(result.exit_code, 1);
  assert.equal(result.failure_category, "subprocess_error");
});

test("database aggregate and child diagnostics count as one check group", () => {
  const rows = [
    { group: "database", status: "failed", executedTests: 4, passedTests: 3, failedTests: 1 },
    { group: "database_importer", substage: "institution_importer", status: "passed", executedTests: 3, passedTests: 3 },
    { group: "database_pgtap", substage: "pgtap", status: "failed", executedTests: 1, failedTests: 1 },
    { group: "rest_storage", status: "passed", executedTests: 46, passedTests: 46 },
  ];
  assert.deepEqual(summarizeQaChecks(rows), { checks: 2, passed: 1, failed: 1, not_run: 0 });
  const summary = renderQaSummary({ checks: rows });
  assert.match(summary, /Check groups: 1\/2 passed, 1 failed, 0 not run\./);
  assert.match(summary, /Discovered \| Executed \| Passed \| Failed \| Skipped \| Not started/);
});

test("pgTAP runner errors do not masquerade as failed assertions", () => {
  const sql = "begin;\nselect plan(2);\nselect ok(true, 'first');\nselect ok(true, 'second');\nrollback;";
  const result = parsePgTapResult({
    sourceFile: "supabase/tests/database/sample_test.sql",
    sqlSource: sql,
    output: "spawn failed: ENOENT",
    exitCode: 1,
  });
  assert.equal(result.status, "failed");
  assert.equal(result.discovered_tests, 2);
  assert.equal(result.executed_tests, 0);
  assert.equal(result.passed_tests, 0);
  assert.equal(result.failed_tests, 0);
  assert.equal(result.not_started_tests, 2);
  assert.equal(result.failure_category, "subprocess_error");
  assert.equal(result.failed_test_ids?.length ?? 0, 0);
});

test("pgTAP requires a valid plan and one observed result per planned assertion", () => {
  const sql = "begin;\nselect plan(3);\nselect ok(true, 'one');\nselect ok(true, 'two');\nselect ok(true, 'three');\nrollback;";
  const noResults = parsePgTapResult({ sourceFile: "supabase/tests/database/sample_test.sql", sqlSource: sql, output: "1..3\n", exitCode: 0 });
  assert.equal(noResults.status, "failed");
  assert.equal(noResults.executed_tests, 0);
  assert.equal(noResults.passed_tests, 0);
  assert.equal(noResults.not_started_tests, 3);
  assert.equal(noResults.failure_category, "setup_error");
  const partial = parsePgTapResult({ sourceFile: "supabase/tests/database/sample_test.sql", sqlSource: sql, output: "1..3\nok 1 - one\nok 2 - two\n", exitCode: 0 });
  assert.equal(partial.status, "failed");
  assert.equal(partial.executed_tests, 2);
  assert.equal(partial.passed_tests, 2);
  assert.equal(partial.not_started_tests, 1);
  const assertionFailure = parsePgTapResult({ sourceFile: "supabase/tests/database/sample_test.sql", sqlSource: "begin;\nselect plan(2);\nselect ok(true, 'one');\nselect ok(false, 'two');\nrollback;", output: "1..2\nok 1 - one\nnot ok 2 - two\n", exitCode: 0 });
  assert.equal(assertionFailure.status, "failed");
  assert.equal(assertionFailure.failed_tests, 1);
});

test("interrupted pgTAP diagnostics identify the SQL file line and subprocess category without raw SQL", () => {
  const sql = "begin;\nselect plan(3);\nselect ok(true, 'first');\nselect ok(true, 'second');\nselect is(1, 1, 'third');\nrollback;";
  const output = "psql:<stdin>:4: ERROR:  42702: column reference is ambiguous\nCONTEXT: PL/pgSQL function public.synthetic_rpc() line 7 at SQL statement\nLINE 1: select private.student_email from private.synthetic_table";
  const result = parsePgTapResult({
    sourceFile: "supabase/tests/database/sample_test.sql",
    sqlSource: sql,
    output,
    exitCode: 3,
  });
  assert.equal(result.status, "failed");
  assert.equal(result.executed_tests, 0);
  assert.equal(result.not_started_tests, 3);
  assert.equal(result.sqlstate, "42702");
  assert.equal(result.failures[0].source, "supabase/tests/database/sample_test.sql");
  assert.equal(result.failures[0].line, 4);
  assert.doesNotMatch(JSON.stringify(result), /private\.student_email|synthetic_table|SQL statement/);

  const spawnFailure = parsePgTapResult({ sourceFile: "supabase/tests/database/sample_test.sql", sqlSource: sql, output: "", exitCode: 1, processErrorCode: "ETIMEDOUT" });
  assert.equal(spawnFailure.failure_category, "subprocess_error");
  assert.equal(spawnFailure.failures[0].process_error_category, "timeout");
});

test("fifteen successful SQL diagnostics aggregate exactly 866 passing assertions", () => {
  const plannedPerFile = [46, 27, 60, 60, 34, 18, 4, 5, 26, 230, 129, 39, 56, 37, 95];
  const records = plannedPerFile.map((count) => ({
    diagnostic: {
      status: "passed",
      discovered_tests: count,
      executed_tests: count,
      passed_tests: count,
      failed_tests: 0,
      skipped_tests: 0,
    },
    processStatus: 0,
    processError: false,
  }));

  assert.deepEqual(aggregatePgTapDiagnostics(records, 15, 866), {
    status: "passed",
    fileCount: 15,
    executedAssertions: 866,
    passedAssertions: 866,
    failedAssertions: 0,
  });
  assert.equal(aggregatePgTapDiagnostics(records.map((record, index) => index === 0
    ? { ...record, processStatus: 1 }
    : record), 15, 866).status, "failed");
  assert.equal(aggregatePgTapDiagnostics(records.slice(1), 15, 866).status, "failed");
});

test("the isolated database runner uses guarded rollback-only psql and enforces the 866 assertion inventory", () => {
  const runner = readFileSync(new URL("./qa-isolated-database.mjs", import.meta.url), "utf8");
  const diagnostics = readFileSync(new URL("./qa-diagnostics.mjs", import.meta.url), "utf8");
  const files = readdirSync(new URL("../supabase/tests/database/", import.meta.url)).filter((file) => file.endsWith(".sql"));
  const planned = files.reduce((sum, file) => sum + Number(readFileSync(new URL("../supabase/tests/database/" + file, import.meta.url), "utf8").match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0), 0);
  assert.equal(files.length, 15);
  assert.equal(planned, 866);
  assert.match(runner, /assertIsolatedQaEnvironment\(\{ projectRoot: QA_PROJECT_ROOT, requireServices: true, env \}\)/);
  assert.match(runner, /"docker", \["exec", "-i", QA_CONTAINER, "psql"/);
  assert.match(runner, /"--set=ON_ERROR_STOP=1"/);
  assert.match(runner, /"--set=VERBOSITY=verbose"/);
  assert.match(runner, /diagnostic\.status !== "passed"/);
  assert.match(runner, /aggregatePgTapDiagnostics\(diagnosticRecords, 15, 866\)/);
  assert.match(runner, /"--output-format", "json"/);
  assert.match(diagnostics, /diagnostic\.executed_tests/);
  assert.match(diagnostics, /diagnostic\.passed_tests/);
  assert.match(diagnostics, /diagnostic\.failed_tests/);
  assert.doesNotMatch(runner, /supabase", "test", "db"/);
});

test("the effective ambassador leaderboard has safe aliases and preserves current eligibility and privacy", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261231020000_campus_ambassador_leaderboard_runtime_fix.sql", import.meta.url), "utf8");
  assert.match(migration, /create or replace function public\.my_campus_ambassador_leaderboard\(/i);
  assert.match(migration, /ranked as\s*\([\s\S]*?from scores as s\s*\)/i);
  assert.match(migration, /private\.is_active_campus_ambassador\(m\.applicant_user_id, m\.cohort_id\)/i);
  assert.match(migration, /join private\.campus_ambassador_leaderboard_consent as consent[\s\S]*?consent\.opted_in/i);
  assert.match(migration, /reversed\.reverses_entry_id = ledger\.id/i);
  assert.match(migration, /'minimum', 5[\s\S]*?ranked\.row_no between o \+ 1 and o \+ n/i);
  assert.match(migration, /return jsonb_build_object\('enabled', false, 'suppressed', true, 'minimum', 5/i);
  assert.match(migration, /from public, anon/);
  assert.match(migration, /to authenticated/);
});

test("Campus Ambassador SQL fixtures cover both leaderboard states and trusted referral review", () => {
  const source = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  assert.match(source, /select\s+plan\(129\)/i);
  assert.match(source, /public\.my_campus_ambassador_leaderboard\('programme'[\s\S]*?'minimum',5[\s\S]*?disabled leaderboard returns its complete privacy-safe response contract/i);
  assert.match(source, /public\.set_my_campus_ambassador_leaderboard_consent\([\s\S]*?public\.my_campus_ambassador_leaderboard\('programme'[\s\S]*?enabled leaderboard executes the score query but suppresses fewer than five opted-in members/i);
  assert.match(source, /select ok\(private\.referral_account_is_eligible\('10000000-0000-4000-8000-000000000010'\)/);
  assert.match(source, /create temporary table phase_9d_test_referral\(id uuid primary key\)/i);
  assert.match(source, /grant select on phase_9d_test_referral to authenticated/i);
  assert.doesNotMatch(source, /grant select,insert,update on phase_9d_test_referral/i);
  assert.match(source, /insert into phase_9d_test_referral\(id\)[\s\S]*?select r\.id from public\.student_referrals as r[\s\S]*?set local request\.jwt\.claim\.sub='10000000-0000-4000-8000-000000000007'[\s\S]*?public\.admin_review_referral\(\(select id from phase_9d_test_referral\)/i);
  assert.match(source, /one reversal audit event identifies the compensating ledger entry and its original award/i);
});

test("Phase 9D.3 growth source keeps tracking private and Campus Impact separate from Z Points", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261230040000_campus_ambassador_growth.sql", import.meta.url), "utf8");
  const signup = readFileSync(new URL("../src/features/auth/actions.ts", import.meta.url), "utf8");
  const redirect = readFileSync(new URL("../src/app/g/[code]/route.ts", import.meta.url), "utf8");
  const qr = readFileSync(new URL("../src/features/ambassadors/components/qr-code.tsx", import.meta.url), "utf8");
  const dbTest = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  assert.match(migration, /growth_enabled boolean not null default false/);
  assert.match(migration, /impact_awards_enabled boolean not null default false/);
  assert.match(migration, /campus_ambassador_tracking_daily/);
  assert.match(migration, /campus_ambassador_impact_award_once_idx/);
  assert.match(migration, /admin_reverse_campus_ambassador_impact_award/);
  assert.match(migration, /unique references public\.student_referrals\(id\)/);
  assert.match(signup, /accountType === "student" && \/\^\[a-f0-9\]\{36\}\$\//);
  assert.match(redirect, /unavailable\(503\)/);
  assert.match(redirect, /unavailable\(404\)/);
  assert.match(redirect, /status, headers: noStoreHeaders/);
  assert.match(redirect, /Cache-Control.*private, no-store/);
  assert.match(redirect, /destination_path.*\/signup\/student/);
  assert.match(qr, /from "qrcode"/);
  assert.match(qr, /toDataURL/);
  assert.doesNotMatch(qr, /api\.qrserver|chart\.googleapis/i);
  assert.match(dbTest, /select plan\(129\)/);
  assert.match(migration, /p_referral_status text default null/);
  assert.match(migration, /admin_campus_ambassador_memberships_by_status/);
  assert.match(dbTest, /admin_campus_ambassador_memberships_by_status/);
  assert.match(dbTest, /expired tracking links resolve to no destination/);
  assert.match(dbTest, /links stop resolving immediately after their owner membership is revoked/);
});

test("an open ambassador cohort must close before activation and rejected transitions remain covered", () => {
  const source = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  const rejectedDirectActivation = source.indexOf("'active')$$,\n  '55000',null,'an open cohort cannot transition directly to active'");
  const closeApplications = source.indexOf("'closed')$$,\n  'authorized administrator closes applications before cohort activation'");
  const activateProgramme = source.indexOf("'active')$$,\n  'administrator activates the programme after its in-date cohort is closed'");
  const activateCohort = source.indexOf("'active')$$,\n  'administrator activates the in-date cohort after the programme is active and applications are closed'");
  assert.ok(rejectedDirectActivation >= 0 && rejectedDirectActivation < closeApplications);
  assert.ok(closeApplications < activateProgramme && activateProgramme < activateCohort);
  assert.match(source, /select plan\(129\)/);
});

test("Explore loading status uses a status role for its accessible busy label", () => {
  const source = readFileSync(new URL("../src/app/(protected)/explore/loading.tsx", import.meta.url), "utf8");
  assert.match(source, /role="status"\s+aria-label="Loading opportunities"\s+aria-busy="true"/);
});

test("Phase 9D SQL tests respect shared private-schema grants and restore trusted role context", () => {
  const workspace = readFileSync(new URL("../supabase/tests/database/phase_9d2_workspace_test.sql", import.meta.url), "utf8");
  assert.match(workspace, /has_schema_privilege\('authenticated','private','USAGE'\)/);
  assert.match(workspace, /has_table_privilege\(api_role\.role_name,ambassador_table\.table_name,'select'\)/);
  assert.match(workspace, /has_function_privilege\(api_role\.role_name,p\.oid,'execute'\)/);
  assert.doesNotMatch(workspace, /not has_schema_privilege\('authenticated','private','USAGE'\)/);

  const foundation = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  const persistedRead = foundation.indexOf("select is((select status from private.campus_ambassador_applications where id=(select id from phase_9d_test_application_two))");
  const privateRoleReset = foundation.lastIndexOf("reset role;", persistedRead);
  const restoreAuthenticated = foundation.indexOf("set local role authenticated;", privateRoleReset);
  const followupAdminRpc = foundation.indexOf("select ok(public.admin_review_campus_ambassador_application", persistedRead);
  assert.ok(persistedRead > 0 && privateRoleReset >= 0 && privateRoleReset < persistedRead);
  assert.ok(restoreAuthenticated > privateRoleReset && restoreAuthenticated < followupAdminRpc);
  assert.match(foundation, /where dedupe_key like 'campus-ambassador:%' or dedupe_key like 'ambassador-training-assigned:%'\),5/);
});

test("Phase 9D covers volatile row-locking RPCs and student training, campaign, and task reads", () => {
  const workspace = readFileSync(new URL("../supabase/tests/database/phase_9d2_workspace_test.sql", import.meta.url), "utf8");
  const foundation = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  const volatilityMigration = readFileSync(new URL("../supabase/migrations/20261230020000_campus_ambassador_locking_rpc_volatility.sql", import.meta.url), "utf8");
  assert.match(workspace, /select plan\(39\)/);
  assert.match(workspace, /all membership read RPCs retain authenticated-only FOR SHARE access and are VOLATILE/);
  assert.match(volatilityMigration, /alter function public\.my_campus_ambassador_training\(uuid\) volatile/i);
  assert.match(volatilityMigration, /alter function public\.my_campus_ambassador_campaigns\(uuid\) volatile/i);
  assert.match(volatilityMigration, /alter function public\.my_campus_ambassador_tasks\(uuid, integer, integer, uuid\) volatile/i);
  assert.match(foundation, /select plan\(129\)/);
  assert.match(foundation, /public\.resolve_campus_ambassador_tracking_link\(text\)/);
  for (const rpc of ["training", "campaigns", "tasks"]) {
    assert.match(foundation, new RegExp("public\\.my_campus_ambassador_" + rpc + "\\("));
  }
  assert.match(foundation, /select is\(jsonb_array_length\(public\.my_campus_ambassador_training/);
  assert.match(foundation, /select is\(jsonb_array_length\(public\.my_campus_ambassador_campaigns/);
  assert.match(foundation, /select is\(\(public\.my_campus_ambassador_tasks/);
});

test("forward recognition correction restores guarded retries and disambiguates effective RPCs", () => {
  const correction = readFileSync(new URL("../supabase/migrations/20261231010000_campus_ambassador_qa_root_corrections.sql", import.meta.url), "utf8");
  const recognition = readFileSync(new URL("../supabase/migrations/20261230050000_campus_ambassador_recognition.sql", import.meta.url), "utf8");
  const phaseTest = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  assert.match(correction, /returning completion_review\.id into v_review_id/i);
  assert.match(correction, /where r\.membership_id=v_member\.id and r\.status='changes_requested'[\s\S]*?for update/i);
  assert.match(correction, /v_review\.status not in\('pending','changes_requested'\)/);
  assert.match(correction, /p_decision is null or p_decision not in/);
  assert.match(correction, /p_status is null or p_status not in/);
  assert.match(correction, /where certificate\.id=p_certificate[\s\S]*?for update of certificate/i);
  assert.match(correction, /where referral_code_row\.id=v_link\.referral_code_id/);
  assert.match(correction, /where x\.id=v_link\.membership_id[\s\S]*?for share/i);
  assert.match(correction, /grant execute on function public\.resolve_campus_ambassador_tracking_link\(text\) to anon,authenticated/);
  const reconcileDefinitions = [...recognition.matchAll(/create or replace function public\.admin_reconcile_campus_ambassador_achievements/gi)];
  assert.equal(reconcileDefinitions.length, 2);
  assert.match(recognition.slice(reconcileDefinitions.at(-1).index), /return private\.reconcile_campus_ambassador_achievements\(p_membership,u\)/);
  assert.match(recognition.slice(reconcileDefinitions.at(-1).index), /has_role\('administrator'\)/);
  assert.match(recognition.slice(reconcileDefinitions.at(-1).index), /achievements_enabled/);
  assert.match(phaseTest, /'null completion decisions are rejected before state mutation'/);
  assert.match(phaseTest, /'null appeal decisions are rejected before state mutation'/);
});

test("privacy request SQL keeps private inspection owner-only and restores caller identity before RPCs", () => {
  const source = readFileSync(new URL("../supabase/tests/database/account_privacy_requests_test.sql", import.meta.url), "utf8");
  assert.match(source, /select plan\(37\)/);
  assert.match(source, /not has_table_privilege\('authenticated','private\.account_privacy_requests','select'\)/);
  const created = source.indexOf("select is(public.create_account_privacy_request('account_deletion'");
  const firstPrivateInspection = source.indexOf("select is((select count(*)::integer from private.account_privacy_requests");
  const adminQueueDenied = source.indexOf("select throws_ok($$select public.admin_list_account_privacy_requests()");
  assert.ok(created > 0 && firstPrivateInspection > created && adminQueueDenied > firstPrivateInspection);
  assert.match(source.slice(created, firstPrivateInspection), /reset role\s*;/i);
  assert.match(source.slice(firstPrivateInspection, adminQueueDenied), /set local role authenticated[\s\S]*?request\.jwt\.claim\.sub='10000000-0000-4000-8000-000000000001'/);
  const cancellation = source.indexOf("select ok(public.cancel_account_privacy_request((select id from privacy_test_request))");
  const stateInspection = source.indexOf("select is((select state from private.account_privacy_requests", cancellation);
  const nextCallerRpc = source.indexOf("select is(public.create_account_privacy_request('data_access'", stateInspection);
  assert.ok(cancellation > 0 && stateInspection > cancellation && nextCallerRpc > stateInspection);
  assert.match(source.slice(cancellation, stateInspection), /reset role\s*;/i);
  assert.match(source.slice(stateInspection, nextCallerRpc), /set local role authenticated[\s\S]*?request\.jwt\.claim\.sub='10000000-0000-4000-8000-000000000001'/);
  const review = source.indexOf("select ok(public.admin_review_account_privacy_request");
  const reviewerInspection = source.indexOf("select is((select state from private.account_privacy_requests", review);
  assert.ok(review > 0 && reviewerInspection > review);
  assert.match(source.slice(review, reviewerInspection), /reset role\s*;/i);
});

test("SQL fixtures reset role before direct private and referral-ledger inspections", () => {
  const directory = new URL("../supabase/tests/database/", import.meta.url);
  const files = readdirSync(directory).filter((file) => file.endsWith(".sql"));
  const violations = [];
  for (const file of files) {
    const source = readFileSync(new URL(file, directory), "utf8");
    const masked = source.split("");
    const maskRange = (start, end) => {
      for (let offset = start; offset < end; offset += 1) if (masked[offset] !== "\n" && masked[offset] !== "\r") masked[offset] = " ";
    };
    for (let offset = 0; offset < source.length;) {
      if (source.startsWith("--", offset)) {
        const end = source.indexOf("\n", offset);
        const stop = end === -1 ? source.length : end;
        maskRange(offset, stop);
        offset = stop;
        continue;
      }
      if (source[offset] === "'") {
        const start = offset++;
        while (offset < source.length) {
          if (source[offset] === "'") {
            if (source[offset + 1] === "'") { offset += 2; continue; }
            offset += 1;
            break;
          }
          offset += 1;
        }
        maskRange(start, offset);
        continue;
      }
      if (source[offset] === "$") {
        const tag = source.slice(offset).match(/^\$[A-Za-z_0-9]*\$/)?.[0];
        if (tag) {
          const close = source.indexOf(tag, offset + tag.length);
          if (close !== -1) {
            const end = close + tag.length;
            maskRange(offset, end);
            offset = end;
            continue;
          }
        }
      }
      offset += 1;
    }
    const code = masked.join("");
    const events = [
      ...[...code.matchAll(/\breset\s+role\s*;|\bset(?:\s+local)?\s+role\s+(authenticated|anon|service_role|postgres)\s*;/gi)]
        .map((match) => ({ offset: match.index, role: match[1]?.toLowerCase() === "postgres" ? "owner" : match[1]?.toLowerCase() ?? "owner" })),
      ...[...code.matchAll(/\b(?:from|join|into|update|delete\s+from)\s+(?:private\s*\.\s*[A-Za-z_][A-Za-z0-9_]*|public\s*\.\s*(?:student_referrals|z_points_ledger))\b/gi)]
        .map((match) => ({ offset: match.index, protectedAccess: true })),
    ].sort((left, right) => left.offset - right.offset);
    let role = "owner";
    for (const event of events) {
      if (event.protectedAccess && role !== "owner") {
        violations.push(`${file}:${code.slice(0, event.offset).split(/\r?\n/).length}:${role}`);
      } else if (event.role) {
        role = event.role;
      }
    }
  }
  assert.deepEqual(violations, []);
});

test("Campus Ambassador rate-limit fixture performs sequential anonymous calls and reconciles the exact inventory", () => {
  const source = readFileSync(new URL("../supabase/tests/database/phase_9d_campus_ambassador_test.sql", import.meta.url), "utf8");
  assert.match(source, /select\s+plan\(129\)/i);
  assert.match(source, /select ok\(not exists\(select 1 from public\.user_roles[\s\S]*?and role::text not in \('student','organiser','moderator','administrator'\)\)\s*,\s*'programme administration does not create an extra global privilege'\)/i);
  const rateStart = source.indexOf("create temporary table phase_9d_test_rate_attempts");
  assert.ok(rateStart >= 0);
  const rateBlock = source.slice(rateStart, rateStart + 5000);
  assert.match(rateBlock, /set local role anon\s*;[\s\S]*?do \$rate_limit\$[\s\S]*?for v_visit in 1\.\.125 loop[\s\S]*?resolve_campus_ambassador_tracking_link\(v_code\)[\s\S]*?end loop;[\s\S]*?\$rate_limit\$;/i);
  assert.match(rateBlock, /count\(\*\)::integer from phase_9d_test_rate_attempts where accepted\),120/i);
  assert.match(rateBlock, /count\(\*\)::integer from phase_9d_test_rate_attempts where not accepted\),5/i);
  assert.match(rateBlock, /'total',120,'window',120,'daily',120/i);
});

test("pgTAP fixtures have a single plan and finish check before rollback", () => {
  const directory = new URL("../supabase/tests/database/", import.meta.url);
  for (const file of readdirSync(directory).filter((name) => name.endsWith(".sql"))) {
    const source = readFileSync(new URL(file, directory), "utf8");
    assert.equal([...source.matchAll(/\bselect\s+plan\s*\(/gi)].length, 1, `${file} has one plan`);
    assert.equal([...source.matchAll(/\bselect\s+\*\s+from\s+finish\s*\(\s*\)/gi)].length, 1, `${file} checks its TAP plan`);
    assert.match(source, /select\s+\*\s+from\s+finish\s*\(\s*\)\s*;\s*rollback\s*;\s*$/i, `${file} rolls back after finish`);
  }
});

test("focused Playwright summaries keep only safe HTTP expectation details and redact private content", () => {
  const detail = safeFailureDetail({ name: "AssertionError", message: "Expected: 403\nReceived: 401\nstudent@example.invalid https://host.invalid/reset?token=private-token" });
  assert.equal(detail, "Expected: 403; Received: 401");
  assert.equal(safeFailureDetail({ name: "AssertionError", message: "Expected: approved\nReceived: pending\nSyed Abrar" }), "Expected: approved; Received: pending");
  assert.equal(safeFailureDetail({ name: "TimeoutError", message: "Timeout 10000ms exceeded while waiting for user@example.invalid" }), "Timeout 10000 ms");
  assert.equal(safeFailureDetail({ name: "AssertionError", message: "ZEVUNIO_A11Y_DIAGNOSTIC /login|color-contrast|serious,/admin/students/[id]|label|moderate" }), "Axe /login color-contrast serious; /admin/students/[id] label moderate");
  assert.equal(safeFailureDetail({ name: "AssertionError", message: "ZEVUNIO_A11Y_DIAGNOSTIC https://private.invalid|color-contrast|serious" }), undefined);
  const report = sanitizePlaywrightReport({ discoveredTests: 1, passedTests: 0, failedTests: 1, skippedTests: 0, tests: [{ status: "failed", title: "safe", source: "tests/e2e/auth.spec.ts", line: 84, category: "assertion_mismatch", detail }] });
  assert.equal(report.failures[0].detail, "Expected 403 Received 401");
  assert.match(renderQaSummary({ checks: [report] }), /Expected 403 Received 401/);
});

test("database lint and npm audit failures expose only privacy-safe root-cause fields", () => {
  assert.deepEqual(safeDatabaseLintDiagnostic("ERROR: 42702: ambiguous identifier in function public.synthetic_rpc() at line 17\nsupabase/migrations/20261230010000_campus_ambassador_workspace.sql"), {
    id: "DBLINT-001",
    migration: "supabase/migrations/20261230010000_campus_ambassador_workspace.sql",
    routine: "public.synthetic_rpc",
    line: 17,
    sqlstate: "42702",
    category: "ambiguous_identifier",
  });
  assert.deepEqual(safeDatabaseLintDiagnostic("lint child exited without structured output"), { id: "DBLINT-001", category: "diagnostic_unavailable" });
  assert.deepEqual(safeDatabaseLintDiagnostic(JSON.stringify([{
    function: "public.synthetic_rpc()",
    issues: [
      { level: "warning", message: "warning detail omitted", sqlState: "01000", statement: { lineNumber: "6" } },
      { level: "error", message: "sensitive SQL text must not be emitted", sqlState: "42702", statement: { lineNumber: "17", text: "sensitive statement" } },
    ],
  }])), { id: "DBLINT-001", routine: "public.synthetic_rpc", line: 17, sqlstate: "42702", category: "ambiguous_identifier" });
  assert.deepEqual(safeDatabaseLintDiagnostic(JSON.stringify({
    warning: "untrusted output omitted",
    result: JSON.stringify([{ function: "private.synthetic_rpc()", issues: [{ level: "error", sqlState: "42883", statement: { lineNumber: "23" } }] }]),
  })), { id: "DBLINT-001", routine: "private.synthetic_rpc", line: 23, sqlstate: "42883", category: "undefined_function" });
  assert.deepEqual(safeNpmAuditDiagnostic("npm error audit endpoint returned an error (ENOTFOUND)"), { kind: "registry_unavailable", code: "ENOTFOUND", category: "network_error" });
  assert.deepEqual(safeNpmAuditDiagnostic(JSON.stringify({ error: { code: "EAI_AGAIN", summary: "registry unavailable" } })), { kind: "audit_service_error", code: "EAI_AGAIN", category: "tool_error" });
  const audit = safeNpmAuditDiagnostic(JSON.stringify({ metadata: { vulnerabilities: { total: 1 } }, vulnerabilities: { sample: { severity: "high", range: "<2.3.4", via: [{ title: "Sample advisory", url: "https://github.com/advisories/GHSA-abcd-efgh-ijkl" }] } } }));
  assert.deepEqual(audit, { kind: "vulnerability_report", total: 1, items: [{ name: "sample", severity: "high", range: "<2.3.4", advisories: ["GHSA-abcd-efgh-ijkl"] }] });
});

test("database lint reports every error with the latest migration and function declaration line", () => {
  const output = JSON.stringify([
    { function: "public.synthetic_one()", issues: [
      { level: "error", message: "private content omitted", sqlState: "42702", statement: { lineNumber: "8", text: "sensitive statement" } },
      { level: "warning", message: "warning omitted", sqlState: "01000", statement: { lineNumber: "9" } },
    ] },
    { function: "private.synthetic_two(uuid)", issues: [
      { level: "error", message: "private content omitted", sqlState: "42703", statement: { lineNumber: "12", text: "sensitive statement" } },
    ] },
  ]);
  const migrations = [
    { path: "supabase/migrations/20261201000000_old.sql", content: "create or replace function public.synthetic_one() returns void language sql as $$ select 1 $$;" },
    { path: "supabase/migrations/20261202000000_new.sql", content: "-- heading\n\ncreate or replace function public.synthetic_one() returns void language sql as $$ select 1 $$;\ncreate or replace function private.synthetic_two(p_id uuid) returns void language sql as $$ select 1 $$;" },
  ];
  const findings = safeDatabaseLintDiagnostics(output, migrations);
  assert.deepEqual(findings, [
    { id: "DBLINT-001", routine: "public.synthetic_one", migration: "supabase/migrations/20261202000000_new.sql", line: 8, functionLine: 3, sqlstate: "42702", category: "ambiguous_identifier" },
    { id: "DBLINT-002", routine: "private.synthetic_two", migration: "supabase/migrations/20261202000000_new.sql", line: 12, functionLine: 4, sqlstate: "42703", category: "undefined_column" },
  ]);
  assert.doesNotMatch(JSON.stringify(findings), /private content|sensitive statement|email|JWT/);
});

test("Playwright diagnostics retain a sanitized exact route and safe page-state categories", () => {
  const report = sanitizePlaywrightReport({ discoveredTests: 1, passedTests: 0, failedTests: 1, skippedTests: 0,
    tests: [{ status: "failed", title: "safe test", source: "tests/e2e/phase9d4-recognition.spec.ts", line: 75,
      category: "assertion_mismatch", route: "/admin/ambassadors/recognition?token=secret", expectedState: "recognition_review",
      actualState: "recognition_unavailable", detail: "owner@example.invalid https://example.invalid/private?token=secret" }] });
  assert.equal(report.failures[0].route, "/admin/ambassadors/recognition");
  assert.equal(report.failures[0].expected_state, "recognition_review");
  assert.equal(report.failures[0].actual_state, "recognition_unavailable");
  assert.doesNotMatch(JSON.stringify(report), /owner@example\.invalid|example\.invalid|secret/);
});

test("REST authorization test requests explicit Supabase status JSON and fixed workdir", () => {
  const source = readFileSync(new URL("./test-supabase-rest.mjs", import.meta.url), "utf8");
  assert.match(source, /\["supabase", "status", "--workdir", process\.cwd\(\), "--output-format", "json"\]/);
  assert.match(source, /linked_project_ref/);
  assert.match(source, /supabase", "\.temp", "project-ref/);
  assert.match(source, /reportQaFailure\("REST-001-STATUS", "setup_error"\)/);
});

test("notification checkpoint diagnostics identify the failing delivery stage", () => {
  const output = ["ZEVUNIO_QA_CHECKPOINT NOTIFY-001", "ZEVUNIO_QA_CHECKPOINT NOTIFY-002", "ZEVUNIO_QA_CHECKPOINT NOTIFY-003", "ZEVUNIO_QA_FAILURE NOTIFY-004-MAILPIT-RECEIPT assertion_mismatch"].join("\n");
  const result = parseCheckpointResults("notifications", output, 1);
  assert.deepEqual(result.failed_test_ids, ["NOTIFY-004-MAILPIT-RECEIPT"]);
  assert.equal(result.failure_category, "assertion_mismatch");
  assert.equal(result.failures[0].source, "scripts/test-notification-worker.mjs");
});

test("timeout, SQLSTATE and subprocess failures are safe categories", () => {
  assert.equal(parseSafeFailure("worker timed out", { exitCode: 1 }).failure_category, "timeout");
  assert.equal(parseSafeFailure("SQLSTATE 57014", { exitCode: 1 }).sqlstate, "57014");
  assert.equal(parseSafeFailure("spawn failed: ENOENT", { exitCode: 1 }).failure_category, "subprocess_error");
});

test("arbitrary credentials, PII, auth URLs, paths, and response bodies never enter reports", () => {
  const token = ["eyJ" + "a".repeat(18), "eyJ" + "b".repeat(18), "eyJ" + "c".repeat(12)].join(".");
  const secret = "sb_secret_" + "test".repeat(4);
  const raw = "response body user@example.invalid +1 (415) 555-0134 " + token + " " + secret + " https://local.invalid/callback?token=abc /home/test-user/private/file.png";
  const output = renderQaSummary({ checks: [parseSafeFailure(raw, { exitCode: 1 })] });
  for (const value of ["user@example.invalid", "415", token, secret, "https://", "/home/test-user", "response body", "abc"]) assert.equal(output.includes(value), false);
});

test("unknown fields and source paths are rejected", () => {
  const parsed = parseStructuredDiagnostics("ZEVUNIO_QA_DIAG " + JSON.stringify({
    group: "rest_storage", status: "failed", executedTests: 1, responseBody: "private response", credential: "secret",
    sourceFiles: ["../../private.txt", "scripts/test-supabase-rest.mjs"],
  }));
  assert.equal(parsed.length, 1);
  assert.equal("responseBody" in parsed[0], false);
  assert.equal("credential" in parsed[0], false);
  assert.deepEqual(parsed[0].source_files, ["scripts/test-supabase-rest.mjs"]);
});

test("summary output cannot inject workflow commands", () => {
  const report = sanitizePlaywrightReport({
    discoveredTests: 1, passedTests: 0, failedTests: 1, skippedTests: 0, notStartedTests: 0,
    tests: [{ status: "failed", title: "::warning:: set-output name=x\nhttps://example.invalid", source: "tests/e2e/auth.spec.ts", line: 9, category: "assertion_mismatch" }],
  });
  const markdown = renderQaSummary({ checks: [report] });
  assert.equal(markdown.includes("::warning::"), false);
  assert.equal(markdown.includes("set-output"), false);
  assert.equal(markdown.includes("https://"), false);
  assert.equal(markdown.includes("\nhttps://"), false);
});

test("Node test output provides counts and safe failure identifiers", () => {
  const summary = parseNodeTestSummary("# tests 3\n# pass 2\n# fail 1\n# skipped 0\nnot ok 3 - safe regression title\n    at file:///tmp/project/scripts/test-qa-diagnostics.mjs:42:1");
  assert.equal(summary.discoveredTests, 3);
  assert.equal(summary.passedTests, 2);
  assert.equal(summary.failedTests, 1);
  assert.equal(summary.failures[0].id, "NODE-003");
  assert.equal(summary.failures[0].source, "scripts/test-qa-diagnostics.mjs");
  assert.equal(summary.failures[0].line, 42);
});

test("failed checks remain failures in the workflow runner", () => {
  const runner = readFileSync(new URL("./qa-isolated.mjs", import.meta.url), "utf8");
  assert.match(runner, /if\s*\(failed\.length\)\s*process\.exitCode\s*=\s*1/);
  assert.match(runner, /say\("\\n" \+ renderQaSummary\(report\)\)/);
  assert.match(runner, /reconcilePlaywrightProcessResult\(report,\s*\{\s*passed,\s*exitCode,\s*signal,\s*failureDetails\s*\}\)/);
  assert.match(runner, /summarizeQaChecks\(results\)/);
  assert.doesNotMatch(runner, /continue-on-error/);
});

test("tracked pgTAP SQL files map every planned assertion to a source line", () => {
  const directory = new URL("../supabase/tests/database/", import.meta.url);
  const files = readdirSync(directory).filter((file) => file.endsWith(".sql"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = readFileSync(new URL(file, directory), "utf8");
    const plan = Number(source.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0);
    assert.ok(plan > 0, file + " has a pgTAP plan");
    assert.equal((source.match(/\bselect\s+plan\s*\(/gi) ?? []).length, 1, file + " has exactly one plan");
    assert.equal((source.match(/\bselect\s+\*\s+from\s+finish\s*\(\s*\)\s*;/gi) ?? []).length, 1, file + " finishes its TAP stream exactly once");
    assert.match(source, /^\s*begin\s*;/i, file + " starts a rollback-only transaction");
    assert.match(source, /\brollback\s*;\s*$/i, file + " rolls back its synthetic fixtures");
    assert.equal(mapPgTapAssertionLines(source).length, plan, file + " maps to every planned assertion");
  }
});

test("hosted workflow remains manual-only, read-only and artifact-free", () => {
  const workflow = readFileSync(new URL("../.github/workflows/zevunio-qa.yml", import.meta.url), "utf8");
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /default: focused/);
  assert.match(workflow, /ZEVUNIO_QA_SCOPE: \$\{\{ inputs\.scope \}\}/);
  assert.doesNotMatch(workflow, /^\s*(?:push|pull_request):/m);
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.doesNotMatch(workflow, /actions\/upload-artifact/);
  assert.match(workflow, /qa-diagnostics\.md/);
  assert.match(workflow, /@d23441a48e516b6c34aea4fa41551a30e30af803/);
  assert.match(workflow, /@249970729cb0ef3589644e2896645e5dc5ba9c38/);
});

test("Phase 9 recovery-only scope skips browser installation and full regression", () => {
  const workflow = readFileSync(new URL("../.github/workflows/zevunio-phase-9e1-privacy-qa.yml", import.meta.url), "utf8");
  const runner = readFileSync(new URL("./qa-isolated.mjs", import.meta.url), "utf8");
  const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(workflow, /workflow_dispatch:[\s\S]*?default: recovery[\s\S]*?- recovery[\s\S]*?- full/);
  assert.match(workflow, /if: inputs\.scope != 'recovery'[\s\S]*?playwright install --with-deps chromium/);
  assert.match(workflow, /if: inputs\.scope != 'recovery'[\s\S]*?npm run qa:phase9e1:test/);
  assert.match(workflow, /if: inputs\.scope == 'recovery'[\s\S]*?npm run qa:phase9e1:recovery/);
  assert.equal(packageJson.scripts["qa:phase9e1:recovery"], "node scripts/qa-isolated-profile.mjs phase9e1 recovery");
  assert.match(runner, /async function runRecoveryQa\(\)/);
  assert.match(runner, /QA scope: synthetic backup\/restore recovery only; browser and unrelated regression suites were not run/);
  assert.match(runner, /assertIsolatedQaEnvironment\(\{ projectRoot, requireServices: true, env \}\)/);
});

test("focused Playwright mode selects exact known failures and rejects an incomplete selection", () => {
  const runner = readFileSync(new URL("./qa-isolated.mjs", import.meta.url), "utf8");
  const expectedTitles = [
    "student confirms email, logs in, gets protected access, and recovers a password",
    "live web and authenticated mobile API student journey qualifies and reverses one referral reward",
    "web and mobile bookmark and notification preference changes share persisted state",
    "student upload distinguishes cookie, empty/malformed Authorization, invalid bearer, and valid bearer modes",
    "authorised organiser cookie uploads require the trusted origin and do not mutate evidence on rejection",
    "ambassador intake remains disabled and the public page clearly shows its unavailable state",
    "ambassador dashboard is student-gated and administrator settings keep campaign publishing disabled",
    "administrator ambassador work queues render while ordinary students cannot open them",
    "axe scans representative public, student and administrator screens for WCAG 2.2 A/AA issues",
    "malformed ambassador tracking links fail closed without caching",
  ];
  for (const title of expectedTitles) assert.ok(runner.includes(title), "focused suite includes " + title);
  assert.match(runner, /report\?\.discovered_tests !== 10/);
  assert.match(runner, /tests\/e2e\/phase42-closure\.spec\.ts/);
  assert.match(runner, /tests\/e2e\/phase9d-ambassadors\.spec\.ts/);
  assert.match(runner, /tests\/e2e\/phase9d3-growth\.spec\.ts/);
  assert.match(runner, /PLAYWRIGHT-FOCUSED-INVENTORY/);
});

test("REST, notification, and public institution checkpoints are stable and unique", () => {
  const root = new URL("../scripts/", import.meta.url);
  for (const [file, prefix, count] of [["test-supabase-rest.mjs", "REST", 46], ["test-notification-worker.mjs", "NOTIFY", 5]]) {
    const source = readFileSync(new URL(file, root), "utf8");
    const ids = [...source.matchAll(new RegExp("reportQaCheckpoint\\(\\\"" + prefix + "-(\\d{3})\\\"\\)", "g"))].map((match) => match[1]);
    assert.equal(ids.length, count, file);
    assert.equal(new Set(ids).size, count, file + " unique IDs");
  }
  const notificationTest = readFileSync(new URL("./test-notification-worker.mjs", root), "utf8");
  assert.match(notificationTest, /reportQaFailure\("NOTIFY-004-WORKER"/);
  assert.match(notificationTest, /reportQaFailure\("NOTIFY-004-MAILPIT-RECEIPT"/);
  assert.match(notificationTest, /state='accepted' and provider_status='accepted'/);
  assert.match(notificationTest, /provider_message_id/);
  assert.match(notificationTest, /provider_accepted_at is not null/);
  assert.match(notificationTest, /hasMailpitReceiptForExactRecipient/);
  assert.match(notificationTest, /previouslySeenMailpitIds/);
  assert.match(notificationTest, /state='accepted'/);
});

test("recovery diagnostics expose only known static failure stages", () => {
  assert.equal(safeRecoveryFailureStage("ZEVUNIO_RECOVERY_STAGE BACKUP-DATABASE_DUMP\nprivate data", "BACKUP"), "BACKUP-DATABASE_DUMP");
  assert.equal(safeRecoveryFailureStage("ZEVUNIO_RECOVERY_STAGE RESTORE-STORAGE_RESTORE", "RESTORE"), "RESTORE-STORAGE_RESTORE");
  assert.equal(safeRecoveryFailureStage("ZEVUNIO_RECOVERY_STAGE RESTORE-STORAGE_RESTORE", "BACKUP"), undefined);
  assert.equal(safeRecoveryFailureStage("ZEVUNIO_RECOVERY_STAGE BACKUP-DATABASE_DUMP secret", "BACKUP"), undefined);
  assert.equal(safeRecoveryFailureStage("ZEVUNIO_RECOVERY_STAGE BACKUP-UNAPPROVED", "BACKUP"), undefined);
});

test("database restore failure diagnostics retain only allowlisted reason codes", () => {
  assert.equal(safeRecoveryFailureStage("ZEVUNIO_RECOVERY_STAGE RESTORE-DATABASE_IMPORT", "RESTORE"), "RESTORE-DATABASE_IMPORT");
  assert.equal(safeRecoveryDatabaseReason("private details\nZEVUNIO_RECOVERY_DB_REASON DB-PERMISSION"), "DB-PERMISSION");
  assert.equal(safeRecoveryDatabaseReason("ZEVUNIO_RECOVERY_DB_REASON DB-PERMISSION extra"), undefined);
  assert.equal(safeRecoveryDatabaseReason("ZEVUNIO_RECOVERY_DB_REASON DB-UNAPPROVED"), undefined);
  assert.deepEqual(safeRecoveryDatabaseDetail("ZEVUNIO_RECOVERY_DB_DETAIL SQLSTATE=23503 TABLE=private.account_erasure_requests CONSTRAINT=subject_fk OPERATION=data-copy"), {
    sqlstate: "23503", table: "private.account_erasure_requests", constraint: "subject_fk", operation: "data-copy",
  });
  assert.equal(safeRecoveryDatabaseDetail("ZEVUNIO_RECOVERY_DB_DETAIL SQLSTATE=23503 TABLE=private.account_erasure_requests DETAIL=private-row"), undefined);
  assert.equal(safeRecoveryDatabaseDetail("ZEVUNIO_RECOVERY_DB_DETAIL CONSTRAINT=bad-name;raw=unsafe"), undefined);
});
