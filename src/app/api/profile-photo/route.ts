import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MAX_PROFILE_PHOTO_BYTES, ProfilePhotoError, sanitizeProfilePhoto } from "@/features/profile/image-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const BUCKET = "student-profile-photos";

function localProfilePhotosEnabled() {
  if (process.env.NODE_ENV === "production" || !process.env.NEXT_PUBLIC_SUPABASE_URL) return false;
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
    return url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname) && url.port === "54321";
  } catch {
    return false;
  }
}

function noStoreHeaders(contentType = "application/json") {
  return { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff", "Content-Type": contentType };
}

async function authenticatedContext() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) return null;
  return { supabase, userId };
}

export async function POST(request: Request) {
  if (!localProfilePhotosEnabled()) return new NextResponse(null, { status: 404, headers: noStoreHeaders() });
  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL;
  const requestOrigin = request.headers.get("origin");
  if (!configuredOrigin || !requestOrigin || requestOrigin !== new URL(configuredOrigin).origin) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403, headers: noStoreHeaders() });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_PROFILE_PHOTO_BYTES + 32_768) return NextResponse.json({ error: "Choose an image smaller than 5 MB." }, { status: 413, headers: noStoreHeaders() });
  const context = await authenticatedContext();
  if (!context) return NextResponse.json({ error: "Sign in to upload a profile photo." }, { status: 401, headers: noStoreHeaders() });
  const [{ data: roles }, { data: verification }, { data: student }] = await Promise.all([
    context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    context.supabase.from("student_verifications").select("status,expires_at").eq("user_id", context.userId).maybeSingle(),
    context.supabase.from("student_profiles").select("academic_reverification_required_at,adult_pilot_attested_at,adult_pilot_policy_version").eq("user_id", context.userId).maybeSingle(),
  ]);
  const isStudent = (roles ?? []).some(({ role }) => role === "student");
  const currentApproval = verification?.status === "approved" && Boolean(verification.expires_at && Date.parse(verification.expires_at) > Date.now())
    && !student?.academic_reverification_required_at && Boolean(student?.adult_pilot_attested_at && student.adult_pilot_policy_version === "adult-only-pilot-v1");
  if (!isStudent || !currentApproval) return NextResponse.json({ error: "A current student approval is required." }, { status: 403, headers: noStoreHeaders() });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose a supported image file." }, { status: 400, headers: noStoreHeaders() });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_PROFILE_PHOTO_BYTES) {
    return NextResponse.json({ error: "Choose an image smaller than 5 MB." }, { status: 413, headers: noStoreHeaders() });
  }

  let bytes: Buffer;
  try {
    bytes = await sanitizeProfilePhoto(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    const message = error instanceof ProfilePhotoError ? error.message : "This image could not be safely processed.";
    return NextResponse.json({ error: message }, { status: 400, headers: noStoreHeaders() });
  }

  const { data: priorPath } = await context.supabase.rpc("authorized_student_photo_path", { p_user_id: context.userId });
  const safeExistingPath = typeof priorPath === "string" && new RegExp(`^${context.userId}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg$`, "i").test(priorPath);
  const objectPath = safeExistingPath && priorPath ? priorPath : `${context.userId}/${randomUUID()}.jpg`;
  const storage = createSupabaseAdminClient().storage.from(BUCKET);
  const { error: uploadError } = await storage.upload(objectPath, bytes, {
    contentType: "image/jpeg", cacheControl: "0", upsert: Boolean(safeExistingPath),
  });
  if (uploadError) return NextResponse.json({ error: "The profile photo could not be saved. Please try again." }, { status: 500, headers: noStoreHeaders() });

  const { error: recordError } = await context.supabase.rpc("save_student_profile_photo_path", { p_object_path: objectPath });
  if (recordError) {
    if (!safeExistingPath) await storage.remove([objectPath]);
    return NextResponse.json({ error: "The uploaded photo could not be confirmed. Please try again." }, { status: 500, headers: noStoreHeaders() });
  }
  return NextResponse.json({ saved: true }, { status: 201, headers: noStoreHeaders() });
}

export async function DELETE(request: Request) {
  if (!localProfilePhotosEnabled()) return new NextResponse(null, { status: 404, headers: noStoreHeaders() });
  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL;
  const requestOrigin = request.headers.get("origin");
  if (!configuredOrigin || !requestOrigin || requestOrigin !== new URL(configuredOrigin).origin) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403, headers: noStoreHeaders() });
  }
  const context = await authenticatedContext();
  if (!context) return NextResponse.json({ error: "Sign in to update your profile photo." }, { status: 401, headers: noStoreHeaders() });

  const [{ data: roles }, { data: verification }, { data: student }] = await Promise.all([
    context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    context.supabase.from("student_verifications").select("status,expires_at").eq("user_id", context.userId).maybeSingle(),
    context.supabase.from("student_profiles").select("academic_reverification_required_at,adult_pilot_attested_at,adult_pilot_policy_version").eq("user_id", context.userId).maybeSingle(),
  ]);
  const isStudent = (roles ?? []).some(({ role }) => role === "student");
  const currentApproval = verification?.status === "approved" && Boolean(verification.expires_at && Date.parse(verification.expires_at) > Date.now())
    && !student?.academic_reverification_required_at && Boolean(student?.adult_pilot_attested_at && student.adult_pilot_policy_version === "adult-only-pilot-v1");
  if (!isStudent || !currentApproval) return NextResponse.json({ error: "A current student approval is required." }, { status: 403, headers: noStoreHeaders() });

  const { data: objectPath, error: pathError } = await context.supabase.rpc("authorized_student_photo_path", { p_user_id: context.userId });
  const safePathPattern = new RegExp(`^${context.userId}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg$`, "i");
  if (pathError || typeof objectPath !== "string" || !safePathPattern.test(objectPath)) {
    return NextResponse.json({ error: "No saved profile photo is available to remove." }, { status: 404, headers: noStoreHeaders() });
  }

  const storage = createSupabaseAdminClient().storage.from(BUCKET);
  const { error: deleteError } = await storage.remove([objectPath]);
  if (deleteError) return NextResponse.json({ error: "The photo could not be deleted. Please retry." }, { status: 503, headers: noStoreHeaders() });
  const [folder, filename] = objectPath.split("/");
  const { data: remainingObjects, error: listError } = await storage.list(folder, { limit: 100, search: filename });
  if (listError || !Array.isArray(remainingObjects) || remainingObjects.some((object) => object.name === filename)) {
    return NextResponse.json({ error: "Photo deletion could not be confirmed. Please retry." }, { status: 503, headers: noStoreHeaders() });
  }
  const { error: completionError } = await createSupabaseAdminClient().rpc("complete_student_profile_photo_deletion", {
    p_user_id: context.userId,
    p_object_path: objectPath,
  });
  if (completionError) return NextResponse.json({ error: "Photo deletion could not be recorded. Upload a replacement or retry." }, { status: 503, headers: noStoreHeaders() });
  const { data: completion } = await context.supabase.rpc("student_profile_completion");
  return NextResponse.json({ removed: true, completion }, { status: 200, headers: noStoreHeaders() });
}

export async function GET(request: Request) {
  const context = await authenticatedContext();
  if (!context) return new NextResponse(null, { status: 401, headers: noStoreHeaders() });
  const requestedUser = new URL(request.url).searchParams.get("userId");
  const targetUser = requestedUser || context.userId;
  if (!/^[0-9a-f-]{36}$/i.test(targetUser)) return new NextResponse(null, { status: 404, headers: noStoreHeaders() });
  const { data: objectPath, error: pathError } = await context.supabase.rpc("authorized_student_photo_path", { p_user_id: targetUser });
  if (pathError) return new NextResponse(null, { status: 404, headers: noStoreHeaders() });
  if (!objectPath || !new RegExp(`^${targetUser}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg$`, "i").test(objectPath)) {
    return new NextResponse(null, { status: 404, headers: noStoreHeaders() });
  }
  const { data, error } = await createSupabaseAdminClient().storage.from(BUCKET).download(objectPath);
  if (error || !data) return new NextResponse(null, { status: 404, headers: noStoreHeaders() });
  return new NextResponse(new Uint8Array(await data.arrayBuffer()), { status: 200, headers: noStoreHeaders("image/jpeg") });
}
