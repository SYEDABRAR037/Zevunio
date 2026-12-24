"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdministrator } from "@/features/auth/server/access";

function value(formData: FormData, name: string) {
  const candidate = formData.get(name);
  return typeof candidate === "string" ? candidate.trim() : "";
}

function safeMessage(message: string) {
  return `/admin/referrals?notice=${encodeURIComponent(message)}`;
}

export async function reviewReferralAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/referrals");
  const referralId = value(formData, "referral_id");
  const decision = value(formData, "decision");
  const reason = value(formData, "reason");
  const confirmation = value(formData, "confirmation");
  if (!/^[0-9a-f-]{36}$/i.test(referralId) || !["under_review", "clear", "confirm_fraud"].includes(decision) || reason.length < 8 || reason.length > 1000 || (decision === "confirm_fraud" && confirmation !== "REVERSE")) {
    redirect(safeMessage("Enter a valid review decision and reason."));
  }
  const { error } = await supabase.rpc("admin_review_referral", { p_referral_id: referralId, p_decision: decision, p_reason: reason });
  if (error) redirect(safeMessage("The referral review could not be saved. Check your permissions and try again."));
  revalidatePath("/admin/referrals");
  revalidatePath("/referrals");
  redirect(safeMessage("Referral review saved."));
}

export async function disableReferralCodeAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/referrals");
  const codeId = value(formData, "code_id");
  const reason = value(formData, "reason");
  if (!/^[0-9a-f-]{36}$/i.test(codeId) || reason.length < 8 || reason.length > 1000) {
    redirect(safeMessage("Enter a valid code and reason."));
  }
  const { error } = await supabase.rpc("admin_disable_referral_code", { p_code_id: codeId, p_reason: reason });
  if (error) redirect(safeMessage("The referral code could not be disabled."));
  revalidatePath("/admin/referrals");
  revalidatePath("/referrals");
  redirect(safeMessage("Referral code disabled."));
}

export async function rotateReferralCodeAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/referrals");
  const codeId = value(formData, "code_id");
  const reason = value(formData, "reason");
  if (!/^[0-9a-f-]{36}$/i.test(codeId) || reason.length < 8 || reason.length > 1000) {
    redirect(safeMessage("Enter a valid code and reason."));
  }
  const { error } = await supabase.rpc("admin_rotate_referral_code", { p_code_id: codeId, p_reason: reason });
  if (error) redirect(safeMessage("The referral code could not be rotated."));
  revalidatePath("/admin/referrals");
  revalidatePath("/referrals");
  redirect(safeMessage("Referral code was rotated. Historical attributions remain unchanged."));
}

export async function adjustZPointsAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/referrals");
  const studentId = value(formData, "student_user_id");
  const pointsText = value(formData, "points");
  const reason = value(formData, "reason");
  const idempotencyKey = value(formData, "idempotency_key");
  const confirmation = value(formData, "confirmation");
  const points = Number(pointsText);
  if (!/^[0-9a-f-]{36}$/i.test(studentId) || !Number.isInteger(points) || points === 0 || Math.abs(points) > 10000 || reason.length < 8 || reason.length > 1000 || confirmation !== "ADJUST") {
    redirect(safeMessage("Enter a valid student, nonzero integer amount and reason."));
  }
  const { error } = await supabase.rpc("admin_adjust_z_points", {
    p_student_user_id: studentId,
    p_points: points,
    p_reason: reason,
    p_idempotency_key: idempotencyKey,
  });
  if (error) redirect(safeMessage("The adjustment could not be applied. Self-benefiting adjustments are blocked."));
  revalidatePath("/admin/referrals");
  revalidatePath("/referrals");
  redirect(safeMessage("Points adjustment recorded."));
}

export async function createReferralPolicyAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/referrals");
  const points = Number(value(formData, "reward_points"));
  const effectiveAt = value(formData, "effective_at");
  const label = value(formData, "label");
  const reason = value(formData, "reason");
  const confirmation = value(formData, "confirmation");
  if (!Number.isInteger(points) || points < 1 || points > 100000 || !Number.isFinite(Date.parse(effectiveAt)) || label.length < 4 || reason.length < 8 || confirmation !== "CREATE") {
    redirect(safeMessage("Enter a valid future reward policy."));
  }
  const { error } = await supabase.rpc("admin_create_referral_reward_policy", {
    p_reward_points: points,
    p_effective_at: new Date(effectiveAt).toISOString(),
    p_label: label,
    p_reason: reason,
  });
  if (error) redirect(safeMessage("The policy could not be created. Its effective time must be in the future."));
  revalidatePath("/admin/referrals");
  redirect(safeMessage("Future reward policy created."));
}
