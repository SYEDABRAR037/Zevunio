"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdministrator, requireAuthenticatedUser } from "@/features/auth/server/access";

type RpcResult = { data: unknown; error: { message: string } | null };
type UntypedRpc = { rpc(name: string, args?: Record<string, unknown>): Promise<RpcResult> };
function invoke(supabase: unknown, name: string, args?: Record<string, unknown>) {
  return (supabase as UntypedRpc).rpc(name, args);
}
function safeStatus(message: string) {
  if (/sign in again/i.test(message)) return "Sign in again before confirming this request.";
  if (/confirmation phrase/i.test(message)) return "The confirmation phrase did not match.";
  return "The request could not be updated. Please reload and try again.";
}

export async function createPrivacyRequestAction(form: FormData) {
  const type = form.get("request_type");
  const phrase = form.get("confirmation_text");
  if ((type !== "data_access" && type !== "account_deletion") || typeof phrase !== "string" || form.get("confirm_request") !== "yes") {
    redirect("/settings/privacy?error=invalid");
  }
  const { supabase } = await requireAuthenticatedUser("/settings/privacy");
  const result = await invoke(supabase, "create_account_privacy_request", {
    p_request_type: type,
    p_confirmation_text: phrase.trim(),
  });
  if (result.error) redirect(`/settings/privacy?error=${encodeURIComponent(safeStatus(result.error.message))}`);
  revalidatePath("/settings/privacy");
  revalidatePath("/admin/privacy-requests");
  redirect("/settings/privacy?submitted=1");
}

export async function cancelPrivacyRequestAction(form: FormData) {
  const requestId = form.get("request_id");
  if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) {
    redirect("/settings/privacy?error=invalid");
  }
  const { supabase } = await requireAuthenticatedUser("/settings/privacy");
  const result = await invoke(supabase, "cancel_account_privacy_request", { p_request_id: requestId });
  if (result.error || result.data !== true) redirect("/settings/privacy?error=cancel");
  revalidatePath("/settings/privacy");
  revalidatePath("/admin/privacy-requests");
  redirect("/settings/privacy?cancelled=1");
}

export async function reviewPrivacyRequestAction(form: FormData) {
  const requestId = form.get("request_id");
  const decision = form.get("decision");
  const decisionCode = form.get("decision_code");
  if (
    typeof requestId !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(requestId) ||
    (decision !== "under_review" && decision !== "declined") ||
    (decision === "declined" &&
      (typeof decisionCode !== "string" ||
        ![
          "needs_identity_confirmation",
          "duplicate_request",
          "not_actionable",
          "policy_review_required",
        ].includes(decisionCode)))
  ) {
    redirect("/admin/privacy-requests?error=invalid");
  }
  const { supabase } = await requireAdministrator("/admin/privacy-requests");
  const result = await invoke(supabase, "admin_review_account_privacy_request", {
    p_request_id: requestId,
    p_decision: decision,
    p_decision_code: decision === "declined" ? decisionCode : null,
  });
  if (result.error || result.data !== true) redirect("/admin/privacy-requests?error=review");
  revalidatePath("/admin/privacy-requests");
  revalidatePath("/settings/privacy");
  redirect("/admin/privacy-requests?reviewed=1");
}
