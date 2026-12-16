import "server-only";

import { redirect } from "next/navigation";
import { requireAuthenticatedUser, requireStudentUser } from "@/features/auth/server/access";

type CompletionPayload = { complete?: boolean };

export async function requireOpportunityStudent(returnPath = "/dashboard") {
  const context = await requireStudentUser(returnPath);
  const [{ data: verified, error: verificationError }, { data: completionData, error: completionError }] = await Promise.all([
    context.supabase.rpc("student_current_verification"),
    context.supabase.rpc("student_profile_completion"),
  ]);

  if (verificationError || !verified) redirect("/verification/status");
  if (completionError) redirect("/profile/complete?access=check");
  const completion = completionData as CompletionPayload | null;
  if (completion?.complete !== true) redirect("/profile/complete");
  return context;
}

export async function requireOpportunityReviewer(returnPath = "/admin/opportunity-submissions") {
  const context = await requireAuthenticatedUser(returnPath);
  const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error || !roles?.some(({ role }) => role === "administrator" || role === "moderator")) redirect("/dashboard");
  return context;
}
