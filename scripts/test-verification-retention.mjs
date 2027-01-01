import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createLocalMaintenanceClient, processVerificationCleanupJob, runVerificationMaintenance } from "./verification-maintenance.mjs";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

if (process.env.ZEVUNIO_QA_MODE !== "1") {
  throw new Error("Retention integration tests require the marked isolated QA environment.");
}
assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });

const admin = createLocalMaintenanceClient();
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
let stage = "load synthetic fixtures";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function uploadSyntheticImage(bucket, path, color) {
  const bytes = await sharp({ create: { width: 20, height: 20, channels: 3, background: color } }).jpeg().toBuffer();
  const { error } = await admin.storage.from(bucket).upload(path, bytes, { contentType: "image/jpeg", upsert: false, cacheControl: "0" });
  if (error) {
    const code = typeof error.statusCode === "string" && /^[A-Z0-9_-]{1,32}$/i.test(error.statusCode) ? error.statusCode : "storage_upload_failed";
    throw Object.assign(new Error("Could not create a synthetic local Storage object."), { code });
  }
}

async function assertObjectAbsent(bucket, path) {
  const slash = path.lastIndexOf("/");
  const { data, error } = await admin.storage.from(bucket).list(path.slice(0, slash), { limit: 100, search: path.slice(slash + 1) });
  assert(!error && !data?.some((object) => object.name === path.slice(slash + 1)), "The cleanup worker left a verification object in Storage.");
}

async function getFixtureUsers() {
  stage = "resolve synthetic student account";
  const { data: student, error: studentError } = await admin.from("profiles").select("user_id")
    .eq("display_name", "Synthetic Unverified Student").maybeSingle();
  if (studentError) throw new Error("Could not load the local synthetic student fixture.");
  stage = "resolve synthetic organiser account";
  const { data: organiser, error: organiserError } = await admin.from("profiles").select("user_id")
    .eq("display_name", "Synthetic Unverified Organiser").maybeSingle();
  if (organiserError) throw new Error("Could not load the local synthetic organiser fixture.");
  stage = "resolve synthetic student and organiser accounts";
  const studentId = student?.user_id;
  const organiserId = organiser?.user_id;
  assert(studentId && organiserId, "Run npm run db:bootstrap:test-users to create local synthetic fixtures.");
  stage = "resolve synthetic organisation application";
  const { data: organisations, error: organisationError } = await admin.from("organisations").select("id").eq("created_by", organiserId).limit(1);
  if (organisationError || !organisations?.[0]?.id) throw new Error("The synthetic organisation application is missing.");
  return { studentId, organiserId, organisationId: organisations[0].id };
}

async function reserveSyntheticUpload(kind, subjectId, actorId, uploadToken, path, color, createObject = true) {
  const bucket = kind === "student" ? "student-verification" : "organisation-verification";
  const reserveRpc = kind === "student" ? "reserve_student_verification_upload" : "reserve_organisation_verification_upload";
  const reserveArgs = kind === "student"
    ? { p_user_id: subjectId, p_upload_token: uploadToken, p_object_path: path }
    : { p_organisation_id: subjectId, p_actor_user_id: actorId, p_upload_token: uploadToken, p_object_path: path };
  const { error: reserveError } = await admin.rpc(reserveRpc, reserveArgs);
  if (reserveError) {
    const code = typeof reserveError.code === "string" && /^[A-Z0-9_-]{1,32}$/.test(reserveError.code) ? reserveError.code : "reservation_failed";
    throw Object.assign(new Error("Could not reserve a local synthetic verification upload."), { code });
  }
  if (createObject) await uploadSyntheticImage(bucket, path, color);
  return { bucket, path };
}

async function markReservationStale(kind, subjectId) {
  const table = kind === "student" ? "student_verifications" : "organiser_verifications";
  const identityColumn = kind === "student" ? "user_id" : "organisation_id";
  const { error } = await admin.from(table)
    .update({ submission_started_at: new Date(Date.now() - 11 * 60_000).toISOString() })
    .eq(identityColumn, subjectId);
  if (error) throw new Error("Could not prepare a synthetic abandoned-upload reservation.");
}

async function main() {
  const { studentId, organiserId, organisationId } = await getFixtureUsers();
  stage = "drain due cleanup left by earlier local runs";
  const previousCleanup = await runVerificationMaintenance(admin);
  assert(previousCleanup.leaseRecoveryRequired === 0, "Earlier local cleanup jobs still need lease recovery before testing.");

  stage = "create synthetic abandoned student uploads";
  const studentPathOne = `${studentId}/${randomUUID()}.jpg`;
  const studentPathTwo = `${studentId}/${randomUUID()}.jpg`;
  const studentPathThree = `${studentId}/${randomUUID()}.jpg`;
  stage = "reserve and store first synthetic student upload";
  const studentDocumentOne = await reserveSyntheticUpload("student", studentId, null, randomUUID(), studentPathOne, "#0C6B5B");
  await markReservationStale("student", studentId);
  stage = "reserve and store second synthetic student upload";
  const studentDocumentTwo = await reserveSyntheticUpload("student", studentId, null, randomUUID(), studentPathTwo, "#12987F");
  await markReservationStale("student", studentId);
  stage = "reserve third synthetic student upload without Storage object";
  const studentMissingObject = await reserveSyntheticUpload("student", studentId, null, randomUUID(), studentPathThree, "#5444cc", false);
  await markReservationStale("student", studentId);

  stage = "create synthetic abandoned organisation upload";
  const organisationPath = `${organisationId}/${randomUUID()}.jpg`;
  const organisationDocument = await reserveSyntheticUpload("organisation", organisationId, organiserId, randomUUID(), organisationPath, "#05261F");
  await markReservationStale("organisation", organisationId);

  stage = "run scheduled expiry and orphan reservation scheduling";
  const { data: expiryResult, error: expiryError } = await admin.rpc("expire_verifications");
  const { data: staleResult, error: staleError } = await admin.rpc("schedule_stale_verification_upload_cleanup");
  assert(!expiryError && typeof expiryResult === "number", "The scheduled expiry step did not run locally.");
  assert(!staleError && typeof staleResult === "number", "The stale-upload scheduler did not run locally.");

  stage = "claim and simulate one transient cleanup failure";
  const { data: firstJobs, error: firstClaimError } = await admin.rpc("claim_verification_document_cleanup", { p_limit: 1 });
  assert(!firstClaimError && firstJobs?.length === 1, "The worker could not claim its first due cleanup job.");
  const retryJob = firstJobs[0];
  const { data: attempts, error: failError } = await admin.rpc("fail_verification_document_cleanup", {
    p_job_id: retryJob.job_id,
    p_claim_token: retryJob.claim_token,
    p_error_code: "storage_api_unavailable",
  });
  assert(!failError && attempts === 1, "A failed cleanup was not scheduled for a retry.");

  stage = "claim remaining jobs concurrently";
  const claims = await Promise.all(Array.from({ length: 3 }, () => admin.rpc("claim_verification_document_cleanup", { p_limit: 1 })));
  const concurrentJobs = claims.flatMap(({ data, error }) => {
    assert(!error, "A concurrent cleanup claim failed.");
    return data ?? [];
  });
  assert(concurrentJobs.length === 3, "Concurrent workers did not claim the remaining due jobs.");
  assert(new Set(concurrentJobs.map((job) => job.job_id)).size === 3, "Concurrent workers received the same cleanup job.");

  stage = "delete remaining Storage objects";
  const concurrentResults = await Promise.all(concurrentJobs.map((job) => processVerificationCleanupJob(admin, job)));
  assert(concurrentResults.every((result) => result.completed === 1), "At least one concurrent Storage deletion did not complete.");

  stage = "claim and complete retry after backoff";
  await sleep(2_200);
  const { data: retryJobs, error: retryClaimError } = await admin.rpc("claim_verification_document_cleanup", { p_limit: 1 });
  assert(!retryClaimError && retryJobs?.length === 1 && retryJobs[0].job_id === retryJob.job_id && retryJobs[0].attempt_count === 1,
    "The failed job did not become claimable again after its backoff.");
  const retryResult = await processVerificationCleanupJob(admin, retryJobs[0]);
  assert(retryResult.completed === 1, "The retried cleanup did not complete.");

  stage = "verify Storage deletion and orphan metadata behavior";
  await assertObjectAbsent(studentDocumentOne.bucket, studentDocumentOne.path);
  await assertObjectAbsent(studentDocumentTwo.bucket, studentDocumentTwo.path);
  await assertObjectAbsent(studentMissingObject.bucket, studentMissingObject.path);
  await assertObjectAbsent(organisationDocument.bucket, organisationDocument.path);
  await assertObjectAbsent(retryJob.bucket_id, retryJob.object_path);

  const { data: studentRow, error: studentError } = await admin.from("student_verifications")
    .select("status, document_path, submission_token, submission_object_path")
    .eq("user_id", studentId).maybeSingle();
  const { data: organisationRow, error: organisationError } = await admin.from("organiser_verifications")
    .select("status, document_path, submission_token, submission_object_path")
    .eq("organisation_id", organisationId).maybeSingle();
  assert(!studentError && studentRow?.status === "not_submitted" && studentRow.document_path === null
    && studentRow.submission_token === null && studentRow.submission_object_path === null,
  "Orphan cleanup changed the student verification lifecycle or left a stale reservation.");
  assert(!organisationError && organisationRow?.status === "not_submitted" && organisationRow.document_path === null
    && organisationRow.submission_token === null && organisationRow.submission_object_path === null,
  "Orphan cleanup changed the organisation lifecycle or left a stale reservation.");
  const { data: cleanupEvents, error: auditError } = await admin.from("audit_logs").select("id")
    .in("action", ["verification.document_deleted", "verification.orphan_upload_deleted", "verification.document_cleanup_retry"])
    .in("entity_id", [studentId, organisationId, "10000000-0000-4000-8000-000000000002"]);
  assert(!auditError && (cleanupEvents?.length ?? 0) >= 5, "Restricted cleanup audit events were not recorded.");

  console.log("PASS local expiry invocation, stale-reservation scheduling, three concurrent claims, confirmed Storage deletion and retry backoff");
  console.log("PASS missing orphan cleanup is idempotent and leaves verification state unchanged; synthetic objects only");
}

main().catch((error) => {
  const safeCode = typeof error?.code === "string" && /^[A-Z0-9_-]{1,32}$/.test(error.code) ? ` (${error.code})` : "";
  console.error(`Local retention integration test failed during: ${stage}${safeCode}. Sensitive object paths and credentials were not logged.`);
  process.exitCode = 1;
});
