import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { administratorMfaEnforcementEnabled, administratorMfaSatisfied } from "./admin-assurance";

export class AccessDataUnavailableError extends Error {
  constructor() {
    super("Current access information is temporarily unavailable.");
    this.name = "AccessDataUnavailableError";
  }
}

export async function requireAuthenticatedUser(returnPath = "/dashboard") {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) {
    const loginUrl = new URLSearchParams({ next: returnPath });
    redirect(`/login?${loginUrl.toString()}`);
  }

  return {
    supabase,
    userId,
    email: typeof data?.claims?.email === "string" ? data.claims.email : "",
    claims: data.claims as Record<string, unknown>,
  };
}

export async function requireAdministrator(returnPath = "/admin/students") {
  const context = await requireAuthenticatedUser(returnPath);
  const { data: restrictions, error: restrictionError } = await context.supabase.rpc("my_active_restrictions");
  if (restrictionError) throw new AccessDataUnavailableError();
  if (restrictions?.some((restriction) => restriction.scope === "account_access")) redirect("/account/restricted");
  const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error || !roles?.some(({ role }) => role === "administrator")) redirect("/dashboard");
  if (administratorMfaEnforcementEnabled() && !administratorMfaSatisfied(context.claims)) redirect("/admin/security/mfa");
  return context;
}

export async function requireStudentUser(returnPath = "/profile") {
  const context = await requireAuthenticatedUser(returnPath);
  const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error) throw new AccessDataUnavailableError();
  const { data: restrictions, error: restrictionError } = await context.supabase.rpc("my_active_restrictions");
  if (restrictionError) throw new AccessDataUnavailableError();
  if (restrictions?.some((restriction) => restriction.scope === "account_access")) redirect("/account/restricted");
  if (roles?.some(({ role }) => role === "administrator" || role === "moderator")) redirect("/admin/verifications");
  if (!roles?.some(({ role }) => role === "student")) {
    if (roles?.some(({ role }) => role === "organiser")) redirect("/organiser/dashboard");
    redirect("/onboarding/student");
  }
  return context;
}

export async function requirePlatformReviewer(returnPath = "/admin/opportunity-submissions") {
  const context = await requireAuthenticatedUser(returnPath);
  const { data: restrictions, error: restrictionError } = await context.supabase.rpc("my_active_restrictions");
  if (restrictionError) throw new AccessDataUnavailableError();
  if (restrictions?.some((restriction) => restriction.scope === "account_access")) redirect("/account/restricted");
  const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error || !roles?.some(({ role }) => role === "administrator" || role === "moderator")) redirect("/dashboard");
  if (administratorMfaEnforcementEnabled() && roles.some(({ role }) => role === "administrator")
      && !administratorMfaSatisfied(context.claims)) redirect("/admin/security/mfa");
  return context;
}
