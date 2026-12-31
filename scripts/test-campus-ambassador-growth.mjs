import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const migration = read("supabase/migrations/20261230040000_campus_ambassador_growth.sql");
const signup = read("src/features/auth/actions.ts");
const redirect = read("src/app/g/[code]/route.ts");
const growthData = read("src/features/ambassadors/server/growth-data.ts");
const adminExport = read("src/app/api/admin/ambassadors/growth-export/route.ts");
const growthPage = read("src/app/(protected)/ambassadors/growth/page.tsx");
const qrComponent = read("src/features/ambassadors/components/qr-code.tsx");

test("tracking and Impact Score feature flags fail closed by default", () => {
  assert.match(migration, /growth_enabled boolean not null default false/);
  assert.match(migration, /impact_awards_enabled boolean not null default false/);
  assert.match(migration, /if not coalesce\(\(select f\.growth_enabled/);
  assert.match(migration, /if not coalesce\(\(select f\.impact_awards_enabled/);
});

test("visit persistence is aggregate-only and private", () => {
  const start = migration.indexOf("create table private.campus_ambassador_tracking_daily");
  const end = migration.indexOf("\n);", start);
  assert.ok(start >= 0 && end > start);
  const table = migration.slice(start, end);
  assert.match(table, /link_id uuid not null/);
  assert.match(table, /event_day date not null/);
  assert.match(table, /visits bigint not null/);
  assert.doesNotMatch(table, /ip_address|user_agent|visitor_id|device_id|account_id/i);
  assert.match(migration, /alter table private\.campus_ambassador_tracking_daily enable row level security/);
  assert.match(migration, /revoke all on private\.campus_ambassador_tracking_links[^;]*service_role/);
});

test("link resolution checks expiry, revocation, active membership, campaign dates and bounded visits", () => {
  const resolver = migration.slice(migration.indexOf("create or replace function public.resolve_campus_ambassador_tracking_link"), migration.indexOf("create or replace function private.attach_campus_ambassador_attribution"));
  assert.match(resolver, /x\.status='active'/);
  assert.match(resolver, /x\.expires_at>statement_timestamp\(\)/);
  assert.match(resolver, /training_review_status='approved'/);
  assert.match(resolver, /c\.starts_at<=statement_timestamp\(\).*c\.ends_at>statement_timestamp\(\)/);
  assert.match(resolver, /window_visits>=120/);
  assert.match(resolver, /campus_ambassador_tracking_daily/);
});

test("signup carries the short opaque code only for student accounts", () => {
  assert.match(signup, /accountType === "student" && \/\^\[a-f0-9\]\{36\}\$\//);
  assert.match(signup, /formData\.has\("ambassadorTrackingCode"\)/);
  assert.match(signup, /zevunio_ambassador_tracking_code/);
  assert.match(signup, /cookieStore\.delete\("zevunio_ambassador_tracking"\)/);
});

test("public link routing uses internal destinations, no-store responses and distinct service failures", () => {
  assert.match(redirect, /!\/\^\[a-f0-9\]\{36\}\$\/\.test\(code\)/);
  assert.match(redirect, /unavailable\(503\)/);
  assert.match(redirect, /unavailable\(404\)/);
  assert.match(redirect, /status, headers: noStoreHeaders/);
  assert.match(redirect, /Cache-Control.*private, no-store/);
  assert.match(redirect, /\/signup\/student/);
  assert.match(redirect, /opportunities/);
  assert.doesNotMatch(redirect, /new URL\(row\.destination_path\s*,\s*row\./);
});

test("attribution uses the existing single-level referral workflow and unique foreign key", () => {
  assert.match(migration, /perform private\.attribute_new_referral\(new\.id,new\.raw_user_meta_data->>'zevunio_referral_code'\)/);
  assert.match(migration, /perform private\.attach_campus_ambassador_attribution\(new\.id,new\.raw_user_meta_data->>'zevunio_ambassador_tracking_code'\)/);
  assert.match(migration, /referral_id uuid not null unique references public\.student_referrals\(id\)/);
  assert.match(migration, /x\.applicant_user_id<>p_user/);
  assert.match(migration, /on conflict\(referral_id\) do nothing/);
});

test("Impact Score has versioned policies, one award per source, and compensating reversals", () => {
  assert.match(migration, /version integer not null unique/);
  assert.match(migration, /campus_ambassador_impact_award_once_idx/);
  assert.match(migration, /reverses_entry_id uuid unique/);
  assert.match(migration, /admin_reverse_campus_ambassador_impact_award/);
  assert.match(migration, /admin_reconcile_campus_ambassador_impact/);
  assert.match(migration, /on conflict do nothing returning id into i/);
});

test("administrator growth export is authenticated, aggregate-only and non-cacheable", () => {
  assert.match(adminExport, /requireAdministrator/);
  assert.match(adminExport, /private, no-store/);
  assert.match(adminExport, /getAdminAmbassadorGrowth/);
  assert.doesNotMatch(adminExport, /referred_user_id|student_email|identity_document/);
  assert.match(adminExport, /\[\\u0000-\\u0020\]\*\[=\+\\-@\]/);
  assert.match(adminExport, /parsed\.toISOString\(\)\.slice\(0, 10\) !== value/);
});

test("growth reports support server-validated referral and administrator membership status filters", () => {
  assert.match(growthData, /p_referral_status: referralStatus/);
  assert.match(growthPage, /name="referral_status"/);
  assert.match(migration, /admin_campus_ambassador_memberships_by_status/);
  assert.match(migration, /p_status not in\('training_pending','active','suspended','withdrawn','expired','revoked'\)/);
});

test("local QR rendering produces a PNG without a third-party QR service", async () => {
  const qr = require("qrcode");
  const buffer = await qr.toBuffer("https://example.invalid/g/0123456789abcdef0123456789abcdef0123", {
    errorCorrectionLevel: "M", margin: 4, width: 384, type: "png",
  });
  assert.equal(buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.match(qrComponent, /toDataURL/);
  assert.doesNotMatch(qrComponent, /qrserver|chart\.googleapis/i);
});
