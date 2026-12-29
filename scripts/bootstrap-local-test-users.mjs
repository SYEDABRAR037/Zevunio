import { randomBytes, randomUUID } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!apiUrl || !secretKey) {
  throw new Error("Set the local Supabase URL and secret key in the ignored .env.local file first.");
}

const parsedApiUrl = new URL(apiUrl);
if (process.env.ZEVUNIO_QA_MODE !== "1") {
  throw new Error("Synthetic role-account rotation is permitted only in the marked isolated QA environment.");
}
const { assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
if (
  parsedApiUrl.protocol !== "http:"
  || !["127.0.0.1", "localhost"].includes(parsedApiUrl.hostname)
  || parsedApiUrl.port !== "56321"
  || !secretKey.startsWith("sb_secret_")
) {
  throw new Error("Refusing to modify accounts unless the Supabase API URL and key are local-development values.");
}

const accountFixtures = [
  { label: "student_verified", email: "zevunio.local.student@example.invalid", name: "Synthetic Verified Student" },
  { label: "student_other_verified", email: "zevunio.local.student-other@example.invalid", name: "Synthetic Other Verified Student" },
  { label: "student_unverified", email: "zevunio.local.student-pending@example.invalid", name: "Synthetic Unverified Student" },
  { label: "student_rejected", email: "zevunio.local.student-rejected@example.invalid", name: "Synthetic Rejected Student" },
  { label: "student_expired", email: "zevunio.local.student-expired@example.invalid", name: "Synthetic Expired Student" },
  { label: "student_revoked", email: "zevunio.local.student-revoked@example.invalid", name: "Synthetic Revoked Student" },
  { label: "organiser_verified", email: "zevunio.local.organiser@example.invalid", name: "Synthetic Verified Organiser" },
  { label: "organiser_unverified", email: "zevunio.local.organiser-pending@example.invalid", name: "Synthetic Unverified Organiser" },
  { label: "moderator", email: "zevunio.local.moderator@example.invalid", name: "Synthetic Moderator" },
  { label: "administrator", email: "zevunio.local.admin@example.invalid", name: "Synthetic Administrator" },
];

const supabase = createClient(apiUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

function runLocalSql(sql) {
  return execFileSync("docker", [
    "exec", "-i", process.env.ZEVUNIO_LOCAL_DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-Atq", "-f", "-",
  ], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] }).trim();
}

const fixtureEmails = accountFixtures.map(({ email }) => `'${email}'`).join(", ");
runLocalSql(`delete from public.organisations where created_by in (select id from auth.users where email in (${fixtureEmails}));`);
const oldIds = runLocalSql(`select id from auth.users where email in (${fixtureEmails});`).split("\n").filter(Boolean);
for (const id of oldIds) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Local fixture account lookup returned an invalid identifier.");
  const { data: oldProfile } = await supabase.from("profiles").select("avatar_path").eq("user_id", id).maybeSingle();
  if (oldProfile?.avatar_path) {
    const { error: photoDeleteError } = await supabase.storage.from("student-profile-photos").remove([oldProfile.avatar_path]);
    if (photoDeleteError) throw new Error("Could not clean up a previous synthetic profile image.");
  }
  const { data: oldVerification, error: verificationLookupError } = await supabase.from("student_verifications")
    .select("document_path").eq("user_id", id).maybeSingle();
  if (verificationLookupError) throw new Error("Could not inspect a previous synthetic verification image.");
  if (oldVerification?.document_path) {
    const { error: verificationDeleteError } = await supabase.storage.from("student-verification").remove([oldVerification.document_path]);
    if (verificationDeleteError) throw new Error("Could not clean up a previous synthetic verification image.");
  }
  const { error } = await supabase.auth.admin.deleteUser(id);
  if (error) throw new Error("Could not rotate a previous local synthetic account.");
}

const credentials = {};
const accountIds = {};
for (const fixture of accountFixtures) {
  const password = `Z${randomBytes(30).toString("base64url")}9a`;
  const { data, error } = await supabase.auth.admin.createUser({
    email: fixture.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: fixture.name },
  });
  if (error || !data.user?.id) throw new Error(`Could not create the local synthetic ${fixture.label} account (HTTP ${error?.status ?? "unknown"}, ${error?.code ?? "auth_error"}).`);
  credentials[fixture.label] = { email: fixture.email, password };
  accountIds[fixture.label] = data.user.id;
}

const studentId = accountIds.student_verified;
const otherStudentId = accountIds.student_other_verified;
const unverifiedStudentId = accountIds.student_unverified;
const rejectedStudentId = accountIds.student_rejected;
const expiredStudentId = accountIds.student_expired;
const revokedStudentId = accountIds.student_revoked;
const organiserId = accountIds.organiser_verified;
const unverifiedOrganiserId = accountIds.organiser_unverified;
const moderatorId = accountIds.moderator;
const administratorId = accountIds.administrator;
const ids = [studentId, otherStudentId, unverifiedStudentId, rejectedStudentId, expiredStudentId, revokedStudentId, organiserId, unverifiedOrganiserId, moderatorId, administratorId];
if (ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) throw new Error("Local Auth did not return valid synthetic account IDs.");

runLocalSql(`
insert into public.user_roles(user_id, role) values
  ('${moderatorId}', 'moderator'),
  ('${administratorId}', 'administrator');

insert into public.student_profiles(
  user_id, college_id, branch_id, academic_year, graduation_year,
  adult_pilot_attested_at, adult_pilot_policy_version,
  verified_college_id, verified_branch_id, verified_academic_year, verified_graduation_year,
  course_id, verified_course_id, verified_education_level
) values
  ('${studentId}', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 3, 2028, now(), 'adult-only-pilot-v1', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 3, 2028, (select id from public.academic_courses where code='btech' limit 1), (select id from public.academic_courses where code='btech' limit 1), 'undergraduate'),
  ('${otherStudentId}', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 2, 2029, now(), 'adult-only-pilot-v1', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 2, 2029, (select id from public.academic_courses where code='btech' limit 1), (select id from public.academic_courses where code='btech' limit 1), 'undergraduate'),
  ('${unverifiedStudentId}', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000002', 2, 2029, now(), 'adult-only-pilot-v1', null, null, null, null, (select id from public.academic_courses where code='bdes' limit 1), null, 'undergraduate'),
  ('${rejectedStudentId}', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 1, 2030, now(), 'adult-only-pilot-v1', null, null, null, null, (select id from public.academic_courses where code='btech' limit 1), null, 'undergraduate'),
  ('${expiredStudentId}', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 3, 2028, now(), 'adult-only-pilot-v1', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 3, 2028, (select id from public.academic_courses where code='btech' limit 1), (select id from public.academic_courses where code='btech' limit 1), 'undergraduate'),
  ('${revokedStudentId}', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 3, 2028, now(), 'adult-only-pilot-v1', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 3, 2028, (select id from public.academic_courses where code='btech' limit 1), (select id from public.academic_courses where code='btech' limit 1), 'undergraduate');

update public.student_verifications set
  status='approved', submitted_at=now()-interval '2 days', reviewed_at=now()-interval '1 day',
  reviewed_by='${moderatorId}', expires_at=now()+interval '1 year', retention_delete_at=now()-interval '1 day'
where user_id='${studentId}';

update public.student_verifications set
  status='approved', submitted_at=now()-interval '2 days', reviewed_at=now()-interval '1 day',
  reviewed_by='${moderatorId}', expires_at=now()+interval '1 year', retention_delete_at=now()-interval '1 day'
where user_id='${otherStudentId}';

update public.student_verifications set status='expired', submitted_at=now()-interval '2 days',
  reviewed_at=now()-interval '31 days', reviewed_by='${moderatorId}', expires_at=now()-interval '1 day'
where user_id='${expiredStudentId}';

update public.student_verifications set status='rejected', submitted_at=now()-interval '2 days',
  reviewed_at=now()-interval '1 day', reviewed_by='${moderatorId}', rejection_reason_code='image_unreadable',
  retention_delete_at=now()+interval '6 days'
where user_id='${rejectedStudentId}';

update public.student_verifications set status='revoked', submitted_at=now()-interval '2 days',
  reviewed_at=now()-interval '1 day', reviewed_by='${moderatorId}'
where user_id='${revokedStudentId}';

insert into public.student_interests(user_id, interest_id) values
  ('${studentId}', '41000000-0000-4000-8000-000000000001'),
  ('${otherStudentId}', '41000000-0000-4000-8000-000000000002'),
  ('${unverifiedStudentId}', '41000000-0000-4000-8000-000000000002');

update public.profiles set bio='I enjoy learning, collaborating on student projects and exploring new opportunities.' where user_id='${studentId}';
update public.profiles set bio='A fictional student profile used to validate account isolation.' where user_id='${otherStudentId}';
insert into public.student_profile_skills(user_id,skill_id)
select '${studentId}',id from public.skills where name in ('Python','Communication');
insert into public.student_profile_skills(user_id,skill_id)
select '${otherStudentId}',id from public.skills where name in ('Python','Communication');
insert into public.student_social_profiles(user_id,linkedin_url,instagram_url,github_url,portfolio_url,achievements)
values('${studentId}','https://linkedin.com/in/fictional-zevunio-student','https://instagram.com/fictional_zevunio_student/','https://github.com/fictional-zevunio-student',null,array[]::text[]);
insert into public.student_social_profiles(user_id,linkedin_url,instagram_url,github_url,portfolio_url,achievements)
values('${otherStudentId}','https://linkedin.com/in/fictional-other-student','https://instagram.com/fictional_other_student/','https://github.com/fictional-other-student',null,array[]::text[]);

insert into public.organisations(name, website_url, country_code, created_by) values
  ('Synthetic Local Verified Organisation', 'https://verified-org.example.invalid', 'IN', '${organiserId}'),
  ('Synthetic Local Pending Organisation', 'https://pending-org.example.invalid', 'IN', '${unverifiedOrganiserId}');

insert into public.organiser_verifications(organisation_id, status, submitted_at, reviewed_at, reviewed_by, expires_at, retention_delete_at, organisation_type, official_email, affiliated_college_id, representative_name)
select o.id, case when o.created_by='${organiserId}' then 'approved'::public.verification_status else 'not_submitted'::public.verification_status end,
  case when o.created_by='${organiserId}' then now()-interval '2 days' else null end,
  case when o.created_by='${organiserId}' then now()-interval '1 day' else null end,
  case when o.created_by='${organiserId}' then '${moderatorId}'::uuid else null end,
  case when o.created_by='${organiserId}' then now()+interval '1 year' else null end,
  case when o.created_by='${organiserId}' then now()-interval '1 day' else null end,
  'student_club', case when o.created_by='${organiserId}' then 'verified@example.invalid' else 'pending@example.invalid' end,
  '20000000-0000-4000-8000-000000000001',
  case when o.created_by='${organiserId}' then 'Synthetic Verified Representative' else 'Synthetic Pending Representative' end
from public.organisations o where o.created_by in ('${organiserId}', '${unverifiedOrganiserId}');
`);

const seedEvidence = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <rect width="640" height="400" rx="24" fill="#f7f8fc"/>
  <rect x="22" y="22" width="596" height="356" rx="18" fill="none" stroke="#7165e8" stroke-width="4"/>
  <text x="320" y="174" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#111322">FICTIONAL STUDENT EVIDENCE</text>
  <text x="320" y="226" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#475569">SYNTHETIC TEST IMAGE · NOT A REAL ID</text>
</svg>`)).jpeg().toBuffer();
const { error: seedEvidenceError } = await supabase.storage.from("student-verification").upload(
  "10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000004.jpg",
  seedEvidence,
  { contentType: "image/jpeg", upsert: true, cacheControl: "0" },
);
if (seedEvidenceError) throw new Error("Could not create the local synthetic reviewer image fixture.");

const profileImage = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
  <rect width="640" height="640" rx="320" fill="#ece9ff"/><circle cx="320" cy="320" r="235" fill="#7165e8"/>
  <path d="M200 432c18-79 61-118 120-118s102 39 120 118" fill="#fff"/><circle cx="320" cy="236" r="70" fill="#fff"/>
  <text x="320" y="555" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="700" fill="#111322">TEST</text>
</svg>`)).jpeg({ quality: 88 }).toBuffer();
const profilePhotoPath = `${studentId}/${randomUUID()}.jpg`;
const { error: profilePhotoError } = await supabase.storage.from("student-profile-photos").upload(profilePhotoPath, profileImage, {
  contentType: "image/jpeg", upsert: false, cacheControl: "0",
});
if (profilePhotoError) throw new Error("Could not create the local synthetic student profile image.");
runLocalSql(`update public.profiles set avatar_path='${profilePhotoPath}' where user_id='${studentId}';`);

const otherProfilePhotoPath = `${otherStudentId}/${randomUUID()}.jpg`;
const { error: otherProfilePhotoError } = await supabase.storage.from("student-profile-photos").upload(otherProfilePhotoPath, profileImage, {
  contentType: "image/jpeg", upsert: false, cacheControl: "0",
});
if (otherProfilePhotoError) throw new Error("Could not create the second synthetic verified profile image.");
runLocalSql(`update public.profiles set avatar_path='${otherProfilePhotoPath}' where user_id='${otherStudentId}';`);

// The fixed seed account has Storage metadata for a fictional photo so that
// database profile-completion assertions can run. Supply matching synthetic
// bytes in this disposable QA project so browser coverage does not request a
// nonexistent private object.
const seededStudentPhotoPath = "10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg";
const { error: seededPhotoError } = await supabase.storage.from("student-profile-photos").upload(seededStudentPhotoPath, profileImage, {
  contentType: "image/jpeg", upsert: true, cacheControl: "0",
});
if (seededPhotoError) throw new Error("Could not create the fixed synthetic student profile image fixture.");

for (const fixture of accountFixtures) {
  const { error } = await supabase.auth.signInWithPassword(credentials[fixture.label]);
  if (error) throw new Error(`Could not verify local sign-in for the synthetic ${fixture.label} account.`);
  await supabase.auth.signOut();
}

const outputPath = resolve(process.cwd(), ".local-test-credentials.json");
writeFileSync(outputPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
chmodSync(outputPath, 0o600);
console.log(`Synthetic local test credentials were written with owner-only permissions to ${outputPath}`);
