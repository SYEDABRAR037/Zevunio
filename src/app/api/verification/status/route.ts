import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: identity, error: identityError } = await supabase.auth.getClaims();
  const userId = identity?.claims?.sub;
  if (identityError || typeof userId !== "string") return json({ error: "Sign in to refresh verification status." }, 401);

  const { data: roles, error: rolesError } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (rolesError) return json({ error: "Verification status could not be checked." }, 503);
  if (!roles?.some(({ role }) => role === "student")) return json({ error: "Student verification status was not found." }, 404);

  const [{ data: verification, error: verificationError }, { data: student, error: studentError }] = await Promise.all([
    supabase.from("student_verifications").select("status,submitted_at,reviewed_at,expires_at,rejection_reason_code").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profiles").select("academic_reverification_required_at").eq("user_id", userId).maybeSingle(),
  ]);
  if (verificationError || studentError) return json({ error: "Verification status could not be checked." }, 503);

  const rawStatus = verification?.status ?? "not_submitted";
  const status = student?.academic_reverification_required_at
    ? "reverification_required"
    : rawStatus === "approved" && verification?.expires_at && Date.parse(verification.expires_at) <= Date.now()
      ? "expired"
      : rawStatus;
  const state = {
    status,
    submittedAt: verification?.submitted_at ?? null,
    reviewedAt: verification?.reviewed_at ?? null,
    expiresAt: verification?.expires_at ?? null,
    rejectionReasonCode: verification?.rejection_reason_code ?? null,
  };
  return json({ ...state, version: JSON.stringify(state) });
}
