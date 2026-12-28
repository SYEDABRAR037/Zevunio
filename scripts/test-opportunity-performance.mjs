import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { QA_CONTAINER, QA_PORTS, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!apiUrl || !publishableKey || !secretKey || new URL(apiUrl).port !== String(QA_PORTS.api)) {
  throw new Error("The marked local performance test credentials are incomplete.");
}

const credentialsPath = resolve(process.cwd(), ".local-test-credentials.json");
if (readFileSync(credentialsPath).length === 0 || (statSync(credentialsPath).mode & 0o777) !== 0o600) {
  throw new Error("Synthetic performance-test credentials must be non-empty and owner-only.");
}
const credentials = JSON.parse(readFileSync(credentialsPath, "utf8"));
const studentCredential = credentials.student_verified;
if (!studentCredential?.email?.endsWith("@example.invalid") || typeof studentCredential.password !== "string") {
  throw new Error("A synthetic verified student is required for authenticated performance checks.");
}

const studentClient = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
const { data: sessionData, error: authError } = await studentClient.auth.signInWithPassword(studentCredential);
if (authError || !sessionData.user?.id) throw new Error("The synthetic verified student could not authenticate for performance checks.");
const studentId = sessionData.user.id;
if (!/^[0-9a-f-]{36}$/i.test(studentId)) throw new Error("The synthetic performance student identifier is invalid.");

const adminClient = createClient(apiUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
// Give every benchmark invocation its own title scope. This prevents a later
// run from deleting stale or unrelated synthetic rows left by another run.
const perfRunId = randomBytes(6).toString("hex");
const perfTitlePrefix = `[QA PERF SYNTHETIC ${perfRunId}] `;
const repeated = 7;
const diagnose50kOnly = process.argv.includes("--diagnose-50k");
const diagnoseProgressive50k = process.argv.includes("--diagnose-progressive-50k");
const diagnoseKeyword50k = process.argv.includes("--diagnose-keyword-50k");
const keywordOnly = process.argv.includes("--keyword-only");
const targetSizes = diagnose50kOnly || diagnoseKeyword50k ? [50_000] : [1_000, 5_000, 10_000, 25_000, 50_000];
const scenarios = [
  ["authenticated_radar", { p_sort: "recommended", p_page_size: 12, p_offset: 0 }],
  ["keyword_search", { p_query: "performance discovery fixture", p_sort: "recent", p_page_size: 12, p_offset: 0 }],
  ["combined_filters", { p_participation_format: "online", p_state: "Maharashtra", p_free_only: true, p_paid_only: false, p_registration_status: "open", p_sort: "closing", p_page_size: 12, p_offset: 0 }],
  ["pagination", { p_sort: "recent", p_page_size: 12, p_offset: 240 }],
];

function runSql(sql, { timeoutMs = 30_000, maxBuffer = 2 * 1024 * 1024 } = {}) {
  return execFileSync("docker", ["exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "true" },
    maxBuffer,
    timeout: timeoutMs,
  }).trim();
}

async function opportunityCount() {
  const { count, error } = await adminClient.from("opportunities").select("id", { count: "exact", head: true });
  if (error || count === null) throw new Error("Could not measure the isolated synthetic opportunity count.");
  return count;
}

function addSyntheticOpportunities(count) {
  if (count < 1) return;
  const safeCount = Math.floor(count);
  const safeStudentId = studentId;
  const sql = `
    begin;
    set local statement_timeout='105s';
    insert into public.opportunities (
      id,title,description,category_id,opportunity_type_id,created_by,status,eligibility_mode,
      participation_format,country_code,state,city,registration_deadline,registration_url,source_url,
      registration_fee,currency_code,participation_mode,minimum_team_size,maximum_team_size,published_at
    )
    select extensions.gen_random_uuid(),
      '${perfTitlePrefix}' || g::text,
      'Synthetic performance discovery fixture for local scale testing. performance discovery fixture. Never a real event.',
      c.id,t.id,'${safeStudentId}'::uuid,'published','unrestricted',
      case when g%3=0 then 'online'::public.participation_format when g%3=1 then 'offline'::public.participation_format else 'hybrid'::public.participation_format end,
      'IN',case when g%4=0 then 'Maharashtra' when g%4=1 then 'Karnataka' when g%4=2 then 'Tamil Nadu' else 'Delhi' end,
      case when g%4=0 then 'Pune' when g%4=1 then 'Bengaluru' when g%4=2 then 'Chennai' else 'New Delhi' end,
      statement_timestamp()+interval '50 days'+(g%30)*interval '1 day',
      'https://zevunio-qa-performance.example.invalid/register/'||g,
      'https://zevunio-qa-performance.example.invalid/source/'||g,
      case when g%2=0 then 0 else 250 end,'INR',
      case when g%3=0 then 'team'::public.participation_mode else 'individual'::public.participation_mode end,
      case when g%3=0 then 2 else null end,case when g%3=0 then 4 else null end,
      statement_timestamp()-((g%30)::text||' days')::interval
    from generate_series(1,${safeCount}) as g
    cross join lateral (
      select id from public.categories where is_active order by sort_order,id offset ((g-1)%3) limit 1
    ) c
      join lateral (
      select id from public.opportunity_types where category_id=c.id and is_active order by sort_order,id limit 1
    ) t on true;
    commit;
  `;
  runSql(sql, { timeoutMs: 115_000 });
  // Refresh planner statistics at every scale boundary so each recorded size
  // includes current estimates after the disposable table grows in batches.
  runSql("analyze public.opportunities;");
}

function explainDiscoveryPlan() {
  const sql = `begin;
    set local role authenticated;
    set local statement_timeout='0';
    select set_config('request.jwt.claim.sub','${studentId}',true);
    select set_config('request.jwt.claim.role','authenticated',true);
    select set_config('request.jwt.claims','{"sub":"${studentId}","role":"authenticated","aud":"authenticated"}',true);
    explain (analyze,buffers,format json)
      select id,title from public.discoverable_opportunities
      where search_document @@ websearch_to_tsquery('simple','performance discovery fixture')
      order by published_at desc,id limit 12;
    rollback;`;
  const raw = execFileSync("docker", ["exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "true" },
    maxBuffer: 2 * 1024 * 1024,
  }).trim();
  const planStart = raw.indexOf("[");
  const planEnd = raw.lastIndexOf("]");
  if (planStart < 0 || planEnd < planStart) throw new Error("The authenticated discovery query plan could not be captured.");
  const planText = raw.slice(planStart, planEnd + 1);
  const explain = JSON.parse(planText)[0];
  return {
    executionMs: explain["Execution Time"],
    planningMs: explain["Planning Time"],
    planRows: explain.Plan["Plan Rows"],
    actualRows: explain.Plan["Actual Rows"],
    rootNode: explain.Plan["Node Type"],
    sharedHitBlocks: explain.Plan["Shared Hit Blocks"] ?? 0,
    sharedReadBlocks: explain.Plan["Shared Read Blocks"] ?? 0,
  };
}

function explainAuthenticatedRpcPlan() {
  const sql = `begin;
    set local role authenticated;
    select set_config('request.jwt.claim.sub','${studentId}',true);
    select set_config('request.jwt.claim.role','authenticated',true);
    select set_config('request.jwt.claims','{"sub":"${studentId}","role":"authenticated","aud":"authenticated"}',true);
    explain (analyze,buffers,format json)
      select id,title from public.search_opportunities(p_sort=>'recommended',p_page_size=>12,p_offset=>0);
    rollback;`;
  const raw = execFileSync("docker", ["exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "true" },
    maxBuffer: 2 * 1024 * 1024,
  }).trim();
  const planStart = raw.indexOf("[");
  const planEnd = raw.lastIndexOf("]");
  if (planStart < 0 || planEnd < planStart) throw new Error("The authenticated recommendation RPC plan could not be captured.");
  const explain = JSON.parse(raw.slice(planStart, planEnd + 1))[0];
  return {
    executionMs: explain["Execution Time"],
    planningMs: explain["Planning Time"],
    planRows: explain.Plan["Plan Rows"],
    actualRows: explain.Plan["Actual Rows"],
    rootNode: explain.Plan["Node Type"],
    sharedHitBlocks: explain.Plan["Shared Hit Blocks"] ?? 0,
    sharedReadBlocks: explain.Plan["Shared Read Blocks"] ?? 0,
  };
}

function explainAuthenticatedPaginationPlan() {
  const sql = `begin;
    set local role authenticated;
    set local statement_timeout='0';
    select set_config('request.jwt.claim.sub','${studentId}',true);
    select set_config('request.jwt.claim.role','authenticated',true);
    select set_config('request.jwt.claims','{"sub":"${studentId}","role":"authenticated","aud":"authenticated"}',true);
    explain (analyze,buffers,format json)
      select id,title,total_count from public.search_opportunities(p_sort=>'recent',p_page_size=>12,p_offset=>240);
    rollback;`;
  const raw = execFileSync("docker", ["exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "true" },
    maxBuffer: 2 * 1024 * 1024,
  }).trim();
  const planStart = raw.indexOf("[");
  const planEnd = raw.lastIndexOf("]");
  if (planStart < 0 || planEnd < planStart) throw new Error("The authenticated pagination query plan could not be captured.");
  const explain = JSON.parse(raw.slice(planStart, planEnd + 1))[0];
  return {
    executionMs: explain["Execution Time"],
    planningMs: explain["Planning Time"],
    planRows: explain.Plan["Plan Rows"],
    actualRows: explain.Plan["Actual Rows"],
    rootNode: explain.Plan["Node Type"],
    sharedHitBlocks: explain.Plan["Shared Hit Blocks"] ?? 0,
    sharedReadBlocks: explain.Plan["Shared Read Blocks"] ?? 0,
  };
}

function percentile(values, fraction) {
  return values[Math.max(0, Math.ceil(values.length * fraction) - 1)];
}

function summarize(samples) {
  const ordered = [...samples].sort((first, second) => first - second);
  const middle = Math.floor(ordered.length / 2);
  const median = ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
  return { medianMs: Number(median.toFixed(2)), p95Ms: Number(percentile(ordered, 0.95).toFixed(2)), samples: samples.length };
}

function parseJsonAfterPlan(logBlock) {
  const planMarker = logBlock.toLowerCase().indexOf("plan:");
  if (planMarker < 0) return null;
  const start = logBlock.slice(planMarker + 5).search(/[\[{]/);
  if (start < 0) return null;
  const source = logBlock.slice(planMarker + 5 + start);
  const first = source[0];
  const closing = first === "[" ? "]" : "}";
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === first || (first === "[" && character === "{")) depth += 1;
    else if (character === closing || (first === "[" && character === "}")) depth -= 1;
    if (depth === 0) {
      try { return JSON.parse(source.slice(0, index + 1)); } catch { return null; }
    }
  }
  return null;
}

function summarizeExplainPlan(explain) {
  const root = Array.isArray(explain) ? explain[0] : explain;
  const plan = root?.Plan ?? root;
  const nodes = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    nodes.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child && typeof child === "object") visit(child);
      } else if (value && typeof value === "object" && typeof value["Node Type"] === "string") {
        visit(value);
      }
    }
  };
  visit(plan);
  const counts = {};
  for (const node of nodes) counts[node["Node Type"]] = (counts[node["Node Type"]] ?? 0) + 1;
  return {
    queryText: typeof root?.["Query Text"] === "string" ? root["Query Text"].slice(0, 120) : null,
    planningMs: root?.["Planning Time"] ?? null,
    executionMs: root?.["Execution Time"] ?? null,
    rootNode: plan?.["Node Type"] ?? null,
    estimatedRows: plan?.["Plan Rows"] ?? null,
    actualRows: plan?.["Actual Rows"] ?? null,
    nodeCounts: counts,
    indexes: [...new Set(nodes.map((node) => node["Index Name"]).filter(Boolean))].sort(),
    sequentialRelations: nodes.filter((node) => node["Node Type"] === "Seq Scan").map((node) => node["Relation Name"] ?? "unknown"),
    highVolumeNodes: nodes.filter((node) => (node["Actual Rows"] ?? 0) >= 1_000).map((node) => ({
      node: node["Node Type"] ?? null,
      relation: node["Relation Name"] ?? null,
      cte: node["CTE Name"] ?? null,
      index: node["Index Name"] ?? null,
      estimatedRows: node["Plan Rows"] ?? null,
      actualRows: node["Actual Rows"] ?? null,
      loops: node["Actual Loops"] ?? null,
    })),
    sortMethods: nodes.filter((node) => node["Node Type"] === "Sort").map((node) => ({ method: node["Sort Method"] ?? null, spaceType: node["Sort Space Type"] ?? null, spaceUsedKb: node["Sort Space Used"] ?? null })),
    sharedHitBlocks: plan?.["Shared Hit Blocks"] ?? null,
    sharedReadBlocks: plan?.["Shared Read Blocks"] ?? null,
    tempReadBlocks: plan?.["Temp Read Blocks"] ?? null,
    tempWrittenBlocks: plan?.["Temp Written Blocks"] ?? null,
  };
}

function captureAuthenticatedKeywordPlan() {
  // auto_explain is already in the isolated Postgres shared_preload_libraries.
  // It logs the PL/pgSQL RETURN QUERY's nested plan, which a Function Scan
  // EXPLAIN wrapper cannot show. This is a bounded, transaction-local 90s
  // diagnostic only. It does not change the API role's 8s statement timeout.
  const startedAt = new Date().toISOString();
  const query = "performance discovery fixture";
  const sqlLiteral = query.replaceAll("'", "''");
  const sql = `begin;
    set local statement_timeout='90s';
    set local auto_explain.log_min_duration='250ms';
    set local auto_explain.log_analyze=on;
    set local auto_explain.log_buffers=on;
    set local auto_explain.log_nested_statements=on;
    set local auto_explain.log_timing=off;
    set local auto_explain.log_format='json';
    set local auto_explain.log_verbose=on;
    set local role authenticated;
    select set_config('request.jwt.claim.sub','${studentId}',true);
    select set_config('request.jwt.claim.role','authenticated',true);
    select set_config('request.jwt.claims','{"sub":"${studentId}","role":"authenticated","aud":"authenticated"}',true);
    select 'PLAN_PID='||pg_backend_pid();
    select 'PLAN_RESULT='||count(*)||':'||coalesce(max(total_count),0)
      from public.search_opportunities(p_query=>'${sqlLiteral}',p_sort=>'recent',p_page_size=>12,p_offset=>0);
    rollback;`;
  const output = runSql(sql, { timeoutMs: 105_000, maxBuffer: 1024 * 1024 });
  const pid = output.match(/PLAN_PID=(\d+)/)?.[1];
  const result = output.match(/PLAN_RESULT=(\d+):(\d+)/);
  if (!pid || !result) throw new Error("The bounded authenticated nested-plan call returned an unexpected shape.");

  const logResult = spawnSync("docker", ["logs", "--since", startedAt, QA_CONTAINER], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "true" },
    maxBuffer: 128 * 1024 * 1024,
    timeout: 60_000,
  });
  if (logResult.error?.code === "ETIMEDOUT") {
    throw new Error("PostgreSQL nested-plan log retrieval exceeded the bounded 60-second limit.");
  }
  if (logResult.error || logResult.status !== 0) {
    throw new Error("The bounded PostgreSQL diagnostic log read did not complete.");
  }
  const logs = `${logResult.stdout ?? ""}\n${logResult.stderr ?? ""}`;
  const lines = logs.split(/\r?\n/);
  const planEvents = [];
  let currentPlanLines = null;
  for (const line of lines) {
    const isLogHeader = /^\[[^\]]+\] \d{4}-\d{2}-\d{2} .* \[\d+\]/.test(line);
    if (isLogHeader) {
      if (currentPlanLines) planEvents.push(currentPlanLines.join("\n"));
      currentPlanLines = line.includes(`[${pid}]`) && /plan:/i.test(line) ? [line] : null;
    } else if (currentPlanLines) {
      currentPlanLines.push(line);
    }
  }
  if (currentPlanLines) planEvents.push(currentPlanLines.join("\n"));
  const exactPlanEvent = planEvents.map((block) => ({ block, explain: parseJsonAfterPlan(block) })).find(({ explain }) => {
    const root = Array.isArray(explain) ? explain[0] : explain;
    const queryText = typeof root?.["Query Text"] === "string" ? root["Query Text"].toLowerCase() : "";
    return queryText.includes("with interest_matches as materialized") && queryText.includes("websearch_to_tsquery");
  });
  if (!exactPlanEvent) {
    throw new Error("auto_explain did not return the exact nested keyword-search plan within its diagnostic window.");
  }
  return {
    returnedRows: Number(result[1]),
    totalCount: Number(result[2]),
    logDurationMs: Number(exactPlanEvent.block.match(/duration:\s*([0-9.]+) ms/i)?.[1] ?? 0),
    plan: summarizeExplainPlan(exactPlanEvent.explain),
  };
}

async function measureRpc(name, args, expectedRows = false) {
  const elapsed = [];
  for (let index = 0; index < repeated + 1; index += 1) {
    const start = performance.now();
    const { data, error } = await studentClient.rpc("search_opportunities", args);
    const duration = performance.now() - start;
    if (error) throw new Error(`Authenticated ${name} search failed at the API boundary (${error.code ?? "unknown"}, HTTP ${error.status ?? "unknown"}): ${String(error.message).slice(0, 240)}`);
    if (expectedRows && !data?.length) throw new Error(`Authenticated ${name} search returned no benchmark rows.`);
    if (index > 0) elapsed.push(duration);
  }
  return summarize(elapsed);
}

async function observeSingleRpc(name, args) {
  const start = performance.now();
  try {
    const { data, error } = await studentClient.rpc("search_opportunities", args);
    const durationMs = Number((performance.now() - start).toFixed(2));
    if (error) {
      return {
        failed: true,
        durationMs,
        code: error.code ?? null,
        status: error.status ?? null,
        message: String(error.message).slice(0, 180),
      };
    }
    return {
      failed: false,
      durationMs,
      returnedRows: Array.isArray(data) ? data.length : null,
      totalCount: Array.isArray(data) && data.length ? data[0].total_count : 0,
    };
  } catch {
    return { failed: true, durationMs: Number((performance.now() - start).toFixed(2)), code: null, status: null, message: `${name} request did not complete.` };
  }
}

async function measureSavedList() {
  const elapsed = [];
  for (let index = 0; index < repeated + 1; index += 1) {
    const start = performance.now();
    const { data, error } = await studentClient.from("saved_opportunities").select("opportunity_id,created_at").order("created_at", { ascending: false }).limit(12);
    const duration = performance.now() - start;
    if (error) throw new Error(`Authenticated saved-opportunity query failed at the API boundary (${error.code ?? "unknown"}, HTTP ${error.status ?? "unknown"}): ${String(error.message).slice(0, 240)}`);
    if (index > 0) elapsed.push(duration);
    if (index === 0 && !Array.isArray(data)) throw new Error("The saved-opportunity query returned an unexpected shape.");
  }
  return summarize(elapsed);
}

async function measureDashboardDataBundle() {
  const elapsed = [];
  for (let index = 0; index < repeated + 1; index += 1) {
    const start = performance.now();
    const results = await Promise.all([
      studentClient.from("profiles").select("display_name").maybeSingle(),
      studentClient.rpc("authorized_student_photo_path", { p_user_id: studentId }),
      studentClient.from("categories").select("id,name,slug,sort_order").eq("is_active", true).order("sort_order"),
      studentClient.from("opportunity_types").select("id,name,slug,category_id,sort_order").eq("is_active", true).order("sort_order"),
      studentClient.from("indian_states").select("name").order("name"),
      studentClient.rpc("get_opportunity_dashboard"),
      studentClient.from("saved_opportunities").select("opportunity_id").limit(100),
    ]);
    const duration = performance.now() - start;
    const failed = results.find((result) => result.error);
    if (failed?.error) throw new Error(`Authenticated dashboard data bundle failed at the API boundary (${failed.error.code ?? "unknown"}, HTTP ${failed.error.status ?? "unknown"}).`);
    const dashboardRows = results[5].data;
    if (!Array.isArray(dashboardRows) || !["recommended", "closing", "recent", "upcoming"].every((section) => dashboardRows.some((row) => row.section === section) || dashboardRows.length === 0)) {
      throw new Error("The authenticated dashboard RPC returned an invalid section payload.");
    }
    if (index > 0) elapsed.push(duration);
  }
  return summarize(elapsed);
}

async function main() {
  const baseline = await opportunityCount();
  const measurements = [];
  let runFailure = null;
  let detailOpportunityId = "";
  let bookmarkCreated = false;
  try {
    for (const target of targetSizes) {
      if (target < baseline) continue;
      const existing = await opportunityCount();
      addSyntheticOpportunities(target - existing);
      const actualCount = await opportunityCount();
      if (actualCount !== target) throw new Error(`Expected ${target} total isolated opportunities but measured ${actualCount}.`);

      if (!detailOpportunityId) {
        const { data, error } = await adminClient.from("opportunities").select("id").like("title", `${perfTitlePrefix}%`).order("created_at").limit(1).single();
        if (error || !data?.id) throw new Error("Could not select an isolated synthetic detail fixture.");
        detailOpportunityId = data.id;
        const { error: bookmarkError } = await adminClient.from("saved_opportunities").upsert({ user_id: studentId, opportunity_id: detailOpportunityId }, { onConflict: "user_id,opportunity_id" });
        if (bookmarkError) throw new Error("Could not create the isolated synthetic saved-opportunity fixture.");
        bookmarkCreated = true;
      }

      if (diagnose50kOnly || (diagnoseProgressive50k && target === 50_000)) {
        const apiObservations = {};
        for (const [name, args] of [scenarios[0], scenarios[1], scenarios[3]]) {
          try {
            apiObservations[name] = await measureRpc(`diagnostic ${name}`, args, true);
          } catch (error) {
            apiObservations[name] = {
              failed: true,
              message: error instanceof Error ? error.message : "The diagnostic API request failed.",
            };
          }
        }
        process.stdout.write(`${JSON.stringify({
          totalOpportunities: actualCount,
          apiObservations,
          authenticatedRecommendationRpcPlan: explainAuthenticatedRpcPlan(),
          authenticatedPaginationRpcPlan: explainAuthenticatedPaginationPlan(),
          diagnosticOnly: true,
        })}\n`);
        continue;
      }
      if (diagnoseKeyword50k) {
        const keywordArgs = scenarios.find(([name]) => name === "keyword_search")[1];
        const apiObservation = await observeSingleRpc("keyword search", keywordArgs);
        const diagnostic = { totalOpportunities: actualCount, exactRequest: keywordArgs, apiObservation, nestedPlan: null };
        measurements.push(diagnostic);
        try {
          diagnostic.nestedPlan = captureAuthenticatedKeywordPlan();
        } catch (error) {
          diagnostic.planCaptureError = error instanceof Error ? error.message : "Bounded nested-plan capture did not complete.";
          runFailure = diagnostic.planCaptureError;
        }
        process.stdout.write(`${JSON.stringify({
          totalOpportunities: actualCount,
          exactRequest: keywordArgs,
          apiObservation,
          nestedPlan: diagnostic.nestedPlan,
          planCaptureError: diagnostic.planCaptureError ?? null,
          apiStatementTimeoutSeconds: 8,
          diagnosticTransactionTimeoutSeconds: 90,
          diagnosticOnly: true,
        })}\n`);
        continue;
      }
      if (diagnoseProgressive50k) continue;

      const operations = {};
      const selectedScenarios = keywordOnly ? scenarios.filter(([name]) => name === "keyword_search") : scenarios;
      for (const [name, args] of selectedScenarios) operations[name] = await measureRpc(name, args, true);
      if (!keywordOnly) {
        operations.detail = await measureRpc("opportunity detail", { p_opportunity_id: detailOpportunityId, p_page_size: 1 }, true);
        operations.saved_opportunities = await measureSavedList();
        operations.dashboard_data_bundle = await measureDashboardDataBundle();
      }
      measurements.push({
        totalOpportunities: actualCount,
        operations,
        discoveryQueryPlan: explainDiscoveryPlan(),
        authenticatedRecommendationRpcPlan: explainAuthenticatedRpcPlan(),
      });
      process.stdout.write(`${JSON.stringify(measurements.at(-1))}\n`);
    }
  } catch (error) {
    runFailure = error instanceof Error ? error.message : "The isolated performance run failed.";
  } finally {
    if (bookmarkCreated) {
      const { error } = await adminClient.from("saved_opportunities").delete().eq("user_id", studentId).eq("opportunity_id", detailOpportunityId);
      if (error) throw new Error("Could not remove the isolated synthetic benchmark bookmark.");
    }
    // The database lifecycle rejects ordinary deletes. Its existing
    // service-role maintenance path permits removal of synthetic fixtures;
    // invoke it only through this marker-checked disposable QA container.
    let cleanupError = null;
    try {
      runSql(`begin;
      set local statement_timeout='100s';
      create index if not exists qa_perf_cleanup_alert_opportunity_id_idx
        on private.notification_alert_events(opportunity_id);
      set local role service_role;
      select set_config('request.jwt.claim.role','service_role',true);
      delete from public.opportunities where title like '${perfTitlePrefix}%';
      reset role;
      drop index if exists private.qa_perf_cleanup_alert_opportunity_id_idx;
      commit;`, { timeoutMs: 115_000 });
    } catch (error) {
      cleanupError = error;
    }
    const cleanupState = runSql(`select
      (select count(*)::text from public.opportunities where title like '${perfTitlePrefix}%')||'|'||
      (select count(*)::text from pg_indexes where schemaname='private' and indexname='qa_perf_cleanup_alert_opportunity_id_idx')||'|'||
      (select count(*)::text from public.saved_opportunities s join public.opportunities o on o.id=s.opportunity_id
        where s.user_id='${studentId}'::uuid and o.title like '${perfTitlePrefix}%');`);
    if (cleanupState !== "0|0|0") {
      if (cleanupError) throw new Error("The benchmark cleanup command timed out and isolated fixture removal could not be confirmed.");
      throw new Error("Run-tagged synthetic performance fixtures, bookmark or cleanup index remain in the disposable database.");
    }
  }

  const finalOpportunityCount = await opportunityCount();
  const report = { generatedAt: new Date().toISOString(), environment: "isolated local Supabase API; authenticated synthetic student; network loopback", baselineOpportunities: baseline, finalOpportunityCount, runId: perfRunId, repeatsPerOperation: repeated, measurements, incompleteReason: runFailure };
  const reportName = diagnoseKeyword50k ? "performance-keyword-50k-diagnostic.json" : "performance.json";
  const reportPath = resolve(process.cwd(), "..", reportName);
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  chmodSync(reportPath, 0o600);
  process.stdout.write(`Saved scale measurements to ${reportPath}; removed all synthetic performance rows and the benchmark bookmark.\n`);
  if (runFailure) throw new Error(`Performance run incomplete: ${runFailure}`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : "The isolated performance run failed."}\n`);
  process.exitCode = 1;
});
