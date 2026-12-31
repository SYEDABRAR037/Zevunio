import nextEnv from "@next/env";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";
import { QA_PORTS } from "./qa-isolated-env.mjs";

nextEnv.loadEnvConfig(process.cwd());
assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const credentialsPath = resolve(process.cwd(), ".local-test-credentials.json");
if (!apiUrl || !publishableKey || !secretKey || new URL(apiUrl).port !== String(QA_PORTS.api)) {
  throw new Error("The isolated synthetic search-test credentials are incomplete.");
}
const credentials = JSON.parse(readFileSync(credentialsPath, "utf8"));
const studentCredential = credentials.student_verified;
if (!studentCredential?.email?.endsWith("@example.invalid") || typeof studentCredential.password !== "string") {
  throw new Error("A synthetic verified student is required for search tests.");
}

const student = createClient(apiUrl, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
const admin = createClient(apiUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
const { error: authError } = await student.auth.signInWithPassword(studentCredential);
if (authError) throw new Error("The synthetic verified student could not authenticate for search tests.");

const checks = [];
async function search(args = {}) {
  const { data, error } = await student.rpc("search_opportunities", { p_page_size: 50, p_sort: "recent", ...args });
  if (error || !data) throw new Error(`Authenticated search failed (${error?.code ?? "unknown"}).`);
  return data;
}
async function searchAll(args = {}) {
  const firstPage = await search({ ...args, p_page_size: 50, p_offset: 0 });
  const expectedTotal = firstPage[0]?.total_count ?? 0;
  const all = [...firstPage];
  for (let offset = all.length; offset < expectedTotal; offset += 50) {
    all.push(...await search({ ...args, p_page_size: 50, p_offset: offset }));
  }
  return all;
}
function record(name, passed) {
  if (!passed) throw new Error(`Search matrix assertion failed: ${name}.`);
  checks.push(name);
}
function compareIds(actualRows, expectedRows) {
  return JSON.stringify(actualRows.map(({ id }) => id)) === JSON.stringify(expectedRows.map(({ id }) => id));
}
function has(rows, key) {
  return rows.find((row) => row[key] !== null && row[key] !== undefined && row[key] !== "");
}
async function assertFilter(name, args, predicate) {
  const actual = await searchAll(args);
  const expected = baseline.filter(predicate);
  record(`${name}: exact returned IDs match the known baseline`, compareIds(actual, expected));
  record(`${name}: exact count matches`, actual[0]?.total_count === expected.length || (!actual.length && expected.length === 0));
  return actual;
}

const baseline = await searchAll();
if (baseline.length < 8 || baseline.length > 5000) throw new Error("The synthetic search baseline is too small or exceeded the bounded comparison range.");
record("verified baseline is non-empty and paginated within bounds", baseline.length >= 8 && baseline.length <= 5000);
record("only currently discoverable published opportunities appear", baseline.every((row) => row.status === "published"));

const keywordTarget = baseline.find((row) => row.title.includes("Student Innovation Sprint")) ?? baseline[0];
const keywordRows = await search({ p_query: keywordTarget.title });
record("keyword search includes the exact matching synthetic title", keywordRows.some(({ id }) => id === keywordTarget.id));
if (keywordTarget.host_name) {
  const hostRows = await search({ p_query: keywordTarget.host_name });
  record("host name search includes its synthetic listing", hostRows.some(({ id }) => id === keywordTarget.id));
}
if (keywordTarget.category_name) {
  const categoryRows = await search({ p_query: keywordTarget.category_name });
  record("category text search includes its synthetic listing", categoryRows.some(({ id }) => id === keywordTarget.id));
}
const interestTarget = baseline.find((row) => row.subject_interests?.length);
if (interestTarget?.subject_interests?.[0]) {
  const interestRows = await search({ p_query: interestTarget.subject_interests[0] });
  record("subject-interest text search includes its tagged listing", interestRows.some(({ id }) => id === interestTarget.id));
}
const skillTarget = baseline.find((row) => row.skill_tags?.length);
if (skillTarget?.skill_tags?.[0]) {
  const skillRows = await search({ p_query: skillTarget.skill_tags[0] });
  record("skill text search includes its tagged listing", skillRows.some(({ id }) => id === skillTarget.id));
}

const categoryTarget = has(baseline, "category_id");
if (categoryTarget) await assertFilter("category filter", { p_category_id: categoryTarget.category_id }, (row) => row.category_id === categoryTarget.category_id);
const typeTarget = has(baseline, "opportunity_type_id");
if (typeTarget) await assertFilter("opportunity type filter", { p_opportunity_type_id: typeTarget.opportunity_type_id }, (row) => row.opportunity_type_id === typeTarget.opportunity_type_id);
const formatTarget = has(baseline, "participation_format");
if (formatTarget) await assertFilter("participation format filter", { p_participation_format: formatTarget.participation_format }, (row) => row.participation_format === formatTarget.participation_format);
const stateTarget = has(baseline, "state");
if (stateTarget) await assertFilter("state filter", { p_state: stateTarget.state }, (row) => row.state?.toLowerCase() === stateTarget.state.toLowerCase());
const cityTarget = has(baseline, "city");
if (cityTarget) await assertFilter("city filter", { p_city: cityTarget.city }, (row) => row.city?.toLowerCase() === cityTarget.city.toLowerCase());
const freeTarget = baseline.find((row) => row.registration_fee === 0);
if (freeTarget) await assertFilter("free-only filter", { p_free_only: true }, (row) => row.registration_fee === 0);
const paidTarget = baseline.find((row) => row.registration_fee > 0);
if (paidTarget) await assertFilter("paid-only filter", { p_paid_only: true }, (row) => row.registration_fee > 0);
await assertFilter("open registration filter", { p_registration_status: "open" }, (row) => !row.registration_opens_at || Date.parse(row.registration_opens_at) <= Date.now());
const openingTarget = baseline.find((row) => row.registration_opens_at && Date.parse(row.registration_opens_at) > Date.now());
if (openingTarget) await assertFilter("upcoming registration filter", { p_registration_status: "opening_soon" }, (row) => Boolean(row.registration_opens_at && Date.parse(row.registration_opens_at) > Date.now()));
const eventTarget = baseline.find((row) => row.starts_at);
if (eventTarget?.starts_at) {
  const start = new Date(Date.parse(eventTarget.starts_at) - 86_400_000).toISOString();
  const end = new Date(Date.parse(eventTarget.starts_at) + 86_400_000).toISOString();
  await assertFilter("event date range", { p_event_from: start, p_event_to: end }, (row) => Boolean(row.starts_at && row.starts_at >= start && row.starts_at <= end));
}
const deadlineTarget = has(baseline, "registration_deadline");
if (deadlineTarget) {
  const exact = deadlineTarget.registration_deadline;
  await assertFilter("registration deadline range", { p_registration_deadline_from: exact, p_registration_deadline_to: exact }, (row) => row.registration_deadline === exact);
}
const modeTarget = has(baseline, "participation_mode");
if (modeTarget) await assertFilter("individual or team mode filter", { p_participation_mode: modeTarget.participation_mode }, (row) => row.participation_mode === modeTarget.participation_mode);

const combinedTarget = baseline.find((row) => row.category_id && row.opportunity_type_id && row.participation_format && row.state && row.city && row.registration_deadline && row.participation_mode);
if (combinedTarget) {
  const combined = {
    p_category_id: combinedTarget.category_id,
    p_opportunity_type_id: combinedTarget.opportunity_type_id,
    p_participation_format: combinedTarget.participation_format,
    p_state: combinedTarget.state,
    p_city: combinedTarget.city,
    p_paid_only: combinedTarget.registration_fee > 0,
    p_free_only: combinedTarget.registration_fee === 0,
    p_participation_mode: combinedTarget.participation_mode,
    p_registration_deadline_from: combinedTarget.registration_deadline,
    p_registration_deadline_to: combinedTarget.registration_deadline,
  };
  await assertFilter("combined category, type, location, price, mode and deadline filters", combined,
    (row) => row.category_id === combinedTarget.category_id
      && row.opportunity_type_id === combinedTarget.opportunity_type_id
      && row.participation_format === combinedTarget.participation_format
      && row.state?.toLowerCase() === combinedTarget.state.toLowerCase()
      && row.city?.toLowerCase() === combinedTarget.city.toLowerCase()
      && ((combinedTarget.registration_fee > 0 && row.registration_fee > 0) || (combinedTarget.registration_fee === 0 && row.registration_fee === 0))
      && row.participation_mode === combinedTarget.participation_mode
      && row.registration_deadline === combinedTarget.registration_deadline);
}

for (const sort of ["recommended", "recent", "closing", "upcoming"]) {
  const rows = await search({ p_sort: sort });
  const key = sort === "recent" ? "published_at" : sort === "closing" ? "registration_deadline" : sort === "upcoming" ? "starts_at" : "score";
  const values = rows.map((row) => row[key] === null ? null : key === "score" ? Number(row[key]) : Date.parse(row[key]));
  const monotonic = values.every((value, index) => index === 0 || value === null || values[index - 1] === null
    || (sort === "recommended" ? Number(values[index - 1]) >= Number(value) : sort === "recent" ? Number(values[index - 1]) >= Number(value) : Number(values[index - 1]) <= Number(value)));
  record(`${sort} sort is monotonic`, monotonic);
}

const firstPage = await search({ p_page_size: 7, p_offset: 0 });
const secondPage = await search({ p_page_size: 7, p_offset: 7 });
const baseSorted = await search({ p_sort: "recent", p_page_size: 50, p_offset: 0 });
record("pagination returns distinct adjacent records", firstPage.every((row) => !secondPage.some((next) => next.id === row.id)));
record("pagination IDs match the deterministic recent-sorted baseline", compareIds(firstPage, baseSorted.slice(0, 7)) && compareIds(secondPage, baseSorted.slice(7, 14)));
record("pagination carries the full filtered result count", secondPage.every((row) => row.total_count === baseSorted[0]?.total_count));

for (const sort of ["unknown", "recommended;select"]){
  const { error } = await student.rpc("search_opportunities", { p_sort: sort, p_page_size: 1 });
  record(`invalid sort ${sort} is rejected`, Boolean(error));
}
const { error: oversizedError } = await student.rpc("search_opportunities", { p_page_size: 51 });
record("oversized result pages are rejected", Boolean(oversizedError));
const { error: invertedError } = await student.rpc("search_opportunities", {
  p_registration_deadline_from: new Date(Date.now() + 86_400_000).toISOString(),
  p_registration_deadline_to: new Date(Date.now() - 86_400_000).toISOString(),
});
record("inverted deadline ranges are rejected", Boolean(invertedError));

const { data: hiddenSynthetic, error: hiddenError } = await admin.from("opportunities")
  .select("id,status").like("title", "[SYNTHETIC DEMO]%").in("status", ["draft", "pending_review", "rejected", "cancelled", "archived"]);
if (hiddenError || !hiddenSynthetic) throw new Error("Could not inspect the synthetic hidden-lifecycle test fixtures.");
for (const hidden of hiddenSynthetic) {
  const rows = await search({ p_opportunity_id: hidden.id, p_page_size: 1 });
  record(`${hidden.status} fixture is absent from active search`, rows.length === 0);
}

process.stdout.write(JSON.stringify({ status: "passed", authenticatedRole: "synthetic verified student", baselineRows: baseline.length, assertions: checks.length, checks }, null, 2) + "\n");
