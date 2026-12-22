import "server-only";

import { redirect } from "next/navigation";
import { AccessDataUnavailableError, requirePlatformReviewer, requireStudentUser } from "@/features/auth/server/access";

type CompletionPayload = { complete?: boolean };

export async function requireOpportunityStudent(returnPath = "/dashboard") {
  const context = await requireStudentUser(returnPath);
  const [{ data: verified, error: verificationError }, { data: completionData, error: completionError }, { data: restrictions, error: restrictionError }] = await Promise.all([
    context.supabase.rpc("student_current_verification"),
    context.supabase.rpc("student_profile_completion"),
    context.supabase.rpc("my_active_restrictions"),
  ]);

  if (verificationError || completionError || restrictionError) throw new AccessDataUnavailableError();
  if (restrictions?.some((restriction) => restriction.scope === "student_access" || restriction.scope === "account_access")) redirect("/account/restricted");
  if (!verified) redirect("/verification/status");
  const completion = completionData as CompletionPayload | null;
  if (completion?.complete !== true) redirect("/profile/complete");
  return context;
}

export async function requireOpportunityReviewer(returnPath = "/admin/opportunity-submissions") {
  return requirePlatformReviewer(returnPath);
}
