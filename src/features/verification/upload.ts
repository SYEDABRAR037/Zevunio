import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseRequestContext } from "@/lib/supabase/request-auth";
import { isUploadOriginAccepted } from "@/lib/supabase/request-auth-header.mjs";
import type { SupabaseRequestContext } from "@/lib/supabase/request-auth";
import { MAX_VERIFICATION_IMAGE_BYTES, sanitizeVerificationImage, VerificationImageError } from "@/features/verification/image-validation";
import { verificationUploadsEnabled } from "@/features/verification/local-only";
import { clamAvConfigFromEnvironment, inspectClamAvHealth, scanWithClamAvInstream } from "@/features/privacy/server/clamav-instream";
import { scanAndPromoteVerificationDocument } from "@/features/privacy/server/verification-quarantine";

const STUDENT_BUCKET = "student-verification";
const ORGANISATION_BUCKET = "organisation-verification";
const MAX_MULTIPART_OVERHEAD = 64 * 1024;

type UploadResult = { status: number; message: string };
type ScanGate = "not_configured_for_synthetic_local" | "clean" | "infected" | "unavailable";
const MAX_SCANNER_SIGNATURE_AGE_MS = 24 * 60 * 60 * 1000;

function jsonResponse(result: UploadResult) {
  return Response.json({ message: result.message }, {
    status: result.status,
    headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" },
  });
}

function hasTrustedCookieOrigin(request: Request) {
  return isUploadOriginAccepted({
    authorizationHeader: request.headers.get("authorization"),
    configuredOrigin: process.env.NEXT_PUBLIC_APP_URL,
    requestOrigin: request.headers.get("origin"),
  });
}

function isUploadFile(value: FormDataEntryValue | null): value is File {
  return value !== null && typeof value !== "string" && typeof value.arrayBuffer === "function";
}

async function scanVerificationImage(bytes: Uint8Array): Promise<ScanGate> {
  const config = clamAvConfigFromEnvironment();
  if (!config.enabled) return "not_configured_for_synthetic_local";
  const health = await inspectClamAvHealth(config);
  const signaturesUpdatedAt = health.signaturesUpdatedAt ? Date.parse(health.signaturesUpdatedAt) : NaN;
  if (!health.available || !Number.isFinite(signaturesUpdatedAt)
      || signaturesUpdatedAt > Date.now() + 60_000
      || Date.now() - signaturesUpdatedAt > MAX_SCANNER_SIGNATURE_AGE_MS) return "unavailable";
  const result = await scanWithClamAvInstream(bytes, config);
  if (result.allowed) return "clean";
  return result.status === "infected" ? "infected" : "unavailable";
}

function scanFailure(result: ScanGate): UploadResult | null {
  if (result === "infected") return { status: 422, message: "This image could not be accepted. Choose another file." };
  if (result === "unavailable") return { status: 503, message: "Document scanning is temporarily unavailable. Please try again later." };
  return null;
}

async function readUpload(request: Request): Promise<{ userId: string; file: File; supabase: SupabaseRequestContext["supabase"] } | UploadResult> {
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength <= 0) {
    return { status: 411, message: "Please submit one image file." };
  }
  if (contentLength > MAX_VERIFICATION_IMAGE_BYTES + MAX_MULTIPART_OVERHEAD) {
    return { status: 413, message: "The image must be 5 MB or smaller." };
  }

  const context = await createSupabaseRequestContext(request);
  const userId = context?.userId;
  if (!context || typeof userId !== "string") return { status: 401, message: "Sign in to submit verification." };

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return { status: 400, message: "Choose a valid image file." };
  }
  const file = formData.get("document");
  if (!isUploadFile(file) || file.size === 0) return { status: 400, message: "Choose a valid image file." };
  if (file.size > MAX_VERIFICATION_IMAGE_BYTES) return { status: 413, message: "The image must be 5 MB or smaller." };
  return { userId, file, supabase: context.supabase };
}

async function cleanupObject(admin: ReturnType<typeof createSupabaseAdminClient>, bucket: string, path: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i.test(path)) return false;
  const { error } = await admin.storage.from(bucket).remove([path]);
  if (error) return false;
  const separator = path.lastIndexOf("/");
  const { data, error: listError } = await admin.storage.from(bucket).list(path.slice(0, separator), {
    limit: 100,
    search: path.slice(separator + 1),
  });
  return !listError && !data?.some((object) => object.name === path.slice(separator + 1));
}

export async function submitStudentVerificationImage(request: Request) {
  if (!verificationUploadsEnabled()) return jsonResponse({ status: 404, message: "Verification uploads are disabled." });
  if (!hasTrustedCookieOrigin(request)) return jsonResponse({ status: 403, message: "Request origin was not accepted." });
  const parsed = await readUpload(request);
  if ("status" in parsed) return jsonResponse(parsed);

  try {
    const input = new Uint8Array(await parsed.file.arrayBuffer());
    const sanitized = await sanitizeVerificationImage(input);
    const admin = createSupabaseAdminClient();
    const uploadToken = randomUUID();
    const path = `${parsed.userId}/${randomUUID()}.jpg`;
    const { data: reservationPath, error: reservationError } = await admin.rpc(
      "reserve_student_verification_upload",
      { p_user_id: parsed.userId, p_upload_token: uploadToken, p_object_path: path },
    );
    if (reservationError) return jsonResponse({ status: reservationError.code === "55P03" ? 409 : 422, message: "Your profile must be complete and your current verification must allow a new submission." });

    const scannerEnabled = clamAvConfigFromEnvironment().enabled;
    let uploaded = scannerEnabled;
    let oldDocumentRemoved = false;
    try {
      if (scannerEnabled) {
        const scanResult = await scanAndPromoteVerificationDocument({
          client: admin,
          subjectId: parsed.userId,
          documentKind: "student",
          targetBucket: STUDENT_BUCKET,
          targetPath: path,
          bytes: sanitized.bytes,
          scan: () => scanVerificationImage(sanitized.bytes).then((result) => result === "clean" ? "clean" : result === "infected" ? "infected" : "unavailable"),
        });
        const failure = scanFailure(scanResult);
        if (failure) {
          await admin.rpc("release_student_verification_upload", {
            p_user_id: parsed.userId, p_upload_token: uploadToken, p_clear_document: false,
          });
          return jsonResponse(failure);
        }
      } else {
        const { error: uploadError } = await admin.storage.from(STUDENT_BUCKET).upload(path, sanitized.bytes, {
          contentType: "image/jpeg", cacheControl: "0", upsert: false,
        });
        if (uploadError) throw new Error("Storage rejected the verification image.");
        uploaded = true;
      }

      if (reservationPath) {
        oldDocumentRemoved = await cleanupObject(admin, STUDENT_BUCKET, reservationPath);
        if (!oldDocumentRemoved) throw new Error("The previous verification file could not be removed.");
      }

      const { error: recordError } = await admin.rpc("record_student_verification_upload", {
        p_user_id: parsed.userId, p_upload_token: uploadToken, p_document_path: path,
      });
      if (recordError) {
        const { data: persisted } = await admin.from("student_verifications")
          .select("status, document_path").eq("user_id", parsed.userId).maybeSingle();
        if (persisted?.status === "pending_review" && persisted.document_path === path) {
          return jsonResponse({ status: 201, message: "Your verification request is awaiting review." });
        }
        throw new Error("The verification request could not be saved.");
      }
      return jsonResponse({ status: 201, message: "Your verification request is awaiting review." });
    } catch {
      const newObjectCleaned = !uploaded || await cleanupObject(admin, STUDENT_BUCKET, path);
      if (newObjectCleaned) {
        await admin.rpc("release_student_verification_upload", {
          p_user_id: parsed.userId, p_upload_token: uploadToken, p_clear_document: oldDocumentRemoved,
        });
      }
      return jsonResponse({ status: 503, message: "We could not finish your submission. Please try again." });
    }
  } catch (error) {
    const message = error instanceof VerificationImageError ? error.message : "We could not process this image. Please try another file.";
    const status = error instanceof VerificationImageError && /5 MB|limits/.test(message) ? 413 : 400;
    return jsonResponse({ status, message });
  }
}

export async function submitOrganisationVerificationImage(request: Request, organisationId: string) {
  if (!verificationUploadsEnabled()) return jsonResponse({ status: 404, message: "Verification uploads are disabled." });
  if (!hasTrustedCookieOrigin(request)) return jsonResponse({ status: 403, message: "Request origin was not accepted." });
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organisationId)) {
    return jsonResponse({ status: 404, message: "Organisation application was not found." });
  }
  const parsed = await readUpload(request);
  if ("status" in parsed) return jsonResponse(parsed);

  const userSupabase = parsed.supabase;
  const { data: membership, error: membershipError } = await userSupabase.from("organisation_members")
    .select("permission").eq("organisation_id", organisationId).eq("user_id", parsed.userId).maybeSingle();
  if (membershipError || !membership || !["owner", "admin"].includes(membership.permission)) {
    return jsonResponse({ status: 404, message: "Organisation application was not found." });
  }

  try {
    const sanitized = await sanitizeVerificationImage(new Uint8Array(await parsed.file.arrayBuffer()));
    const admin = createSupabaseAdminClient();
    const uploadToken = randomUUID();
    const path = `${organisationId}/${randomUUID()}.jpg`;
    const { data: reservationPath, error: reservationError } = await admin.rpc(
      "reserve_organisation_verification_upload",
      { p_organisation_id: organisationId, p_actor_user_id: parsed.userId, p_upload_token: uploadToken, p_object_path: path },
    );
    if (reservationError) return jsonResponse({ status: reservationError.code === "55P03" ? 409 : 422, message: "This organisation application is not ready for evidence submission." });

    const scannerEnabled = clamAvConfigFromEnvironment().enabled;
    let uploaded = scannerEnabled;
    let oldDocumentRemoved = false;
    try {
      if (scannerEnabled) {
        const scanResult = await scanAndPromoteVerificationDocument({
          client: admin,
          subjectId: organisationId,
          documentKind: "organisation",
          targetBucket: ORGANISATION_BUCKET,
          targetPath: path,
          bytes: sanitized.bytes,
          scan: () => scanVerificationImage(sanitized.bytes).then((result) => result === "clean" ? "clean" : result === "infected" ? "infected" : "unavailable"),
        });
        const failure = scanFailure(scanResult);
        if (failure) {
          await admin.rpc("release_organisation_verification_upload", {
            p_organisation_id: organisationId, p_upload_token: uploadToken, p_clear_document: false,
          });
          return jsonResponse(failure);
        }
      } else {
        const { error: uploadError } = await admin.storage.from(ORGANISATION_BUCKET).upload(path, sanitized.bytes, {
          contentType: "image/jpeg", cacheControl: "0", upsert: false,
        });
        if (uploadError) throw new Error("Storage rejected the verification image.");
        uploaded = true;
      }

      if (reservationPath) {
        oldDocumentRemoved = await cleanupObject(admin, ORGANISATION_BUCKET, reservationPath);
        if (!oldDocumentRemoved) throw new Error("The previous verification file could not be removed.");
      }

      const { error: recordError } = await admin.rpc("record_organisation_verification_upload", {
        p_organisation_id: organisationId, p_actor_user_id: parsed.userId,
        p_upload_token: uploadToken, p_document_path: path,
      });
      if (recordError) {
        const { data: persisted } = await admin.from("organiser_verifications")
          .select("status, document_path").eq("organisation_id", organisationId).maybeSingle();
        if (persisted?.status === "pending_review" && persisted.document_path === path) {
          return jsonResponse({ status: 201, message: "Organisation evidence is awaiting review." });
        }
        throw new Error("The organisation verification request could not be saved.");
      }
      return jsonResponse({ status: 201, message: "Organisation evidence is awaiting review." });
    } catch {
      const newObjectCleaned = !uploaded || await cleanupObject(admin, ORGANISATION_BUCKET, path);
      if (newObjectCleaned) {
        await admin.rpc("release_organisation_verification_upload", {
          p_organisation_id: organisationId, p_upload_token: uploadToken, p_clear_document: oldDocumentRemoved,
        });
      }
      return jsonResponse({ status: 503, message: "We could not finish your submission. Please try again." });
    }
  } catch (error) {
    const message = error instanceof VerificationImageError ? error.message : "We could not process this image. Please try another file.";
    const status = error instanceof VerificationImageError && /5 MB|limits/.test(message) ? 413 : 400;
    return jsonResponse({ status, message });
  }
}
