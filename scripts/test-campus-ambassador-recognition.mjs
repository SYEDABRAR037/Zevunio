import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const migration = read("supabase/migrations/20261230050000_campus_ambassador_recognition.sql");
const leaderboardFix = read("supabase/migrations/20261231020000_campus_ambassador_leaderboard_runtime_fix.sql");
const testSql = read("supabase/tests/database/phase_9d4_recognition_test.sql");
const publicVerify = read("src/app/credentials/verify/[token]/page.tsx");
const pdfRoute = read("src/app/api/ambassadors/certificates/[id]/route.ts");
const mobilePdfRoute = read("src/app/api/mobile/ambassadors/certificates/[id]/route.ts");
const pdfSource = read("src/features/ambassadors/server/certificate-pdf.ts");
const adminPage = read("src/app/(protected)/admin/ambassadors/recognition/page.tsx");
const resourcesPage = read("src/app/(protected)/ambassadors/resources/page.tsx");
const authRedirects = read("src/lib/auth/redirects.ts");
const recognitionData = read("src/features/ambassadors/server/recognition-data.ts");

test("the recognition migration adds fail-closed gates and versioned reviewed definitions", () => {
  assert.equal((migration.match(/_enabled boolean not null default false/g) ?? []).length, 7);
  assert.match(migration, /'training-graduate'/);
  assert.match(migration, /'first-qualified-referral'/);
  assert.match(migration, /'opportunity-advocate'/);
  assert.match(migration, /'creative-contributor'/);
  assert.match(migration, /'campus-connector'/);
  assert.match(migration, /'community-builder'/);
  assert.match(migration, /'campus-leadership-recognition'.*'manual_review'/);
  assert.match(migration, /'programme-graduate'/);
});

test("achievement creation uses reviewed sources, idempotency, revocation history and no Z Points mutation", () => {
  assert.match(migration, /on conflict do nothing returning id into aid/);
  assert.match(migration, /achievement_history\(award_id,actor_user_id,event_type,reason\).*'revoked'/s);
  assert.match(migration, /student_referrals r on r\.id=a\.referral_id where a\.membership_id=m\.id and r\.status='qualified'/);
  assert.match(migration, /s\.status='approved' and t\.category=any\(d\.task_categories\)/);
  assert.doesNotMatch(migration, /update public\.z_points_ledger/i);
});

test("certificate issuance is owner-scoped and private PDF output has non-cacheable headers", () => {
  assert.match(migration, /my_campus_ambassador_certificate_pdf_data/);
  assert.match(migration, /m\.applicant_user_id=u and c\.status='issued'/);
  assert.match(migration, /qualifying_evidence jsonb not null/);
  assert.match(migration, /qualifying_evidence=evidence/);
  assert.match(migration, /approved_task_submission/);
  assert.match(migration, /limit greatest\(pol\.minimum_approved_tasks,1\)/);
  assert.match(pdfRoute, /private, no-store, max-age=0/);
  assert.match(pdfRoute, /X-Content-Type-Options/);
  assert.match(pdfRoute, /Referrer-Policy/);
  assert.doesNotMatch(pdfRoute, /NEXT_PUBLIC_SUPABASE_SECRET|SUPABASE_SECRET_KEY/);
});

test("mobile certificate retrieval requires a bearer identity and preserves request cancellation", () => {
  assert.match(mobilePdfRoute, /Authorization.*Bearer/);
  assert.match(mobilePdfRoute, /supabase\.auth\.getUser\(token\)/);
  assert.match(mobilePdfRoute, /my_campus_ambassador_certificate_pdf_data/);
  assert.match(mobilePdfRoute, /status: 401/);
  assert.match(mobilePdfRoute, /status: 404/);
  assert.match(mobilePdfRoute, /status: 503/);
  assert.match(mobilePdfRoute, /AbortSignal\.any\(\[inherited, timeout\]\)/);
  assert.match(mobilePdfRoute, /Cache-Control.*private, no-store/);
  assert.doesNotMatch(mobilePdfRoute, /SUPABASE_SECRET_KEY|service_role/i);
});

test("public certificate verification uses a server-only rate-limited boundary and minimal output", () => {
  assert.match(migration, /grant execute on function public\.verify_campus_ambassador_certificate\(text,bytea\) to service_role/);
  assert.match(migration, /hits>20/);
  assert.match(migration, /window_started_at<=statement_timestamp\(\)-interval '5 minutes'/);
  assert.match(migration, /gen_random_bytes\(32\)/);
  assert.match(publicVerify, /createHmac\("sha256", rateLimitKey\)/);
  assert.match(publicVerify, /createSupabaseAdminClient\(\)/);
  assert.match(publicVerify, /trustedProxyClientIp\(await headers\(\), process\.env\.ZEVUNIO_TRUSTED_PROXY_HMAC_KEY\)/);
  assert.match(publicVerify, /ZEVUNIO_RATE_LIMIT_HMAC_KEY/);
  assert.doesNotMatch(publicVerify, /\.get\(["']x-real-ip["']\)/i);
  assert.match(publicVerify, /robots: \{ index: false, follow: false, noarchive: true \}/);
  assert.doesNotMatch(publicVerify, /email|phone|college_id|document/i);
});

test("leaderboard requires alias consent, suppresses small groups, and excludes reversed score awards", () => {
  assert.match(migration, /public_alias text check/);
  assert.match(migration, /withdrawn_at/);
  assert.match(leaderboardFix, /counts\.total\s*<\s*5/i);
  assert.match(leaderboardFix, /not\s+exists\s*\(\s*select\s+1\s+from\s+private\.campus_ambassador_impact_ledger\s+as\s+reversed\s+where\s+reversed\.reverses_entry_id\s*=\s*ledger\.id\s*\)/i);
  assert.match(testSql, /counts\\\.total\[\[:space:\]\]\*<\[\[:space:\]\]\*5/);
  assert.match(testSql, /reverses_entry_id\[\[:space:\]\]\*=\[\[:space:\]\]\*ledger\\\.id/);
  assert.doesNotMatch(testSql, /reverses_entry_id=l\.id/);
  assert.match(leaderboardFix, /'badges',\s*coalesce/i);
  assert.match(leaderboardFix, /public\.my_campus_ambassador_leaderboard\(\s*p_scope text/i);
  assert.match(leaderboardFix, /ranked as \([\s\S]*?from scores as s/i);
  assert.match(leaderboardFix, /private\.is_active_campus_ambassador\(m\.applicant_user_id, m\.cohort_id\)/i);
  assert.match(leaderboardFix, /'minimum', 5[\s\S]*?ranked\.row_no between o \+ 1 and o \+ n/i);
  assert.match(leaderboardFix, /'enabled', false, 'suppressed', true, 'minimum', 5/i);
  assert.match(leaderboardFix, /from public, anon[\s\S]*?to authenticated/);
});

test("resource approvals are provenance-bound and stay inside campaign campus scope", () => {
  assert.match(migration, /source_provenance text/);
  assert.match(migration, /usage_rights text/);
  assert.match(migration, /approved_use_instructions text/);
  assert.match(migration, /campus_ambassador_campaign_campuses cc on cc\.campaign_id=c\.id and cc\.college_id=/);
  assert.match(resourcesPage, /Source provenance/);
  assert.match(resourcesPage, /safeHttps/);
});

test("partnership proposals contain no third-party contact fields and require separate written authorization", () => {
  assert.match(migration, /admin_record_campus_partnership_authorization/);
  assert.match(migration, /admin_revoke_campus_partnership_authorization/);
  assert.match(migration, /public_listing_allowed boolean not null default false/);
  assert.match(migration, /permission_reference text not null/i);
  assert.doesNotMatch(migration, /contact_phone|contact_email|phone_number/);
  assert.match(migration, /Proposal approval is not a formal partnership/);
});

test("notification fan-out is deduplicated and enabled resource messages are scope-limited", () => {
  assert.match(migration, /notify_campus_ambassador_administrators/);
  assert.match(migration, /on conflict\(source_event_key\) where source_event_key is not null do nothing/);
  assert.match(migration, /campus_ambassador_notifications_enabled\(m\.applicant_user_id\)/);
  assert.match(migration, /New approved ambassador resource/);
  assert.match(migration, /Partnership proposal received/);
  assert.match(migration, /Programme completion review received/);
});

test("administrator review workspace is protected and records separate decisions", () => {
  assert.match(adminPage, /requireAdministrator\("\/admin\/ambassadors\/recognition"\)/);
  assert.match(adminPage, /Versioned achievement policies/);
  assert.match(adminPage, /Leaderboard consent moderation/);
  assert.match(adminPage, /Certificate requests/);
  assert.match(adminPage, /Certificate correction and appeals/);
  assert.match(adminPage, /Campus collaboration proposals/);
  assert.match(adminPage, /This status view does not activate product features/i);
  assert.match(adminPage, /Written permission reference/);
  assert.doesNotMatch(read("src/features/ambassadors/recognition-actions.ts"), /adminSetRecognitionFeatureAction/);
  assert.match(migration, /revoke all on function public\.admin_set_campus_ambassador_recognition_feature\(text,boolean,text\) from authenticated,service_role/);
});

test("recognition login return paths are explicitly allowlisted while live administrator and RPC checks remain", () => {
  assert.match(authRedirects, /"\/admin\/ambassadors\/recognition"/);
  assert.match(authRedirects, /"\/ambassadors\/achievements"/);
  assert.match(authRedirects, /safePaths\.has\(pathname\) \? pathname : fallback/);
  assert.match(adminPage, /requireAdministrator\("\/admin\/ambassadors\/recognition"\)/);
  assert.match(recognitionData, /admin_campus_ambassador_recognition_configuration/);
  assert.match(recognitionData, /admin_campus_ambassador_recognition_queue/);
  assert.match(recognitionData, /admin_campus_ambassador_completion_queue/);
  assert.match(recognitionData, /safeParse\(result\.data\)/);
  assert.match(migration, /if u is null or not private\.has_role\('administrator'\) then raise exception 'administrator access required'/);
});

test("PDF source builds an in-process document with verified programme details and no fake signature", async () => {
  const source = pdfSource.replace(/^import\s+["']server-only["'];\s*/m, "");
  const javascript = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
  const pdfModule = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`);
  const bytes = pdfModule.buildAmbassadorCertificatePdf({
    certificate_number: "ZEV-2026-ABC1234567890123",
    recipient: "Asha (Student)\\QA",
    type: "participation",
    issued_at: "2026-12-30T10:00:00.000Z",
    programme: "Zevunio Campus Ambassador Program",
    cohort: "Synthetic cohort",
    programme_start: "2026-01-01T00:00:00.000Z",
    programme_end: "2026-12-31T00:00:00.000Z",
    description: "Participation supported by approved programme contributions.",
    issuer: "Zevunio",
    tagline: "Discover beyond your campus.",
  });
  const pdf = bytes.toString("ascii");
  assert.equal(pdf.startsWith("%PDF-1.4"), true);
  assert.match(pdf, /Programme period/);
  assert.match(pdf, /Participation supported by approved programme contributions/);
  assert.ok(pdf.includes(String.raw`Asha \(Student\)\\QA`));
  assert.match(pdf, /honorary programme recognition record/);
  assert.doesNotMatch(pdf, /SIGNATURE|UNIVERSITY ENDORSEMENT/);
  const xref = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  assert.ok(Number.isInteger(xref) && pdf.slice(xref).startsWith("xref\n"));
});

test("recognition SQL regression inventory plans exactly 56 rollback-only assertions", () => {
  assert.match(testSql, /^begin;\s*select plan\(56\);/);
  assert.match(testSql, /finish\(\);\s*rollback;\s*$/);
  assert.equal((testSql.match(/^select (?:ok|is)\(/gm) ?? []).length, 56);
});
