import { redirect } from "next/navigation";
import { AdminMfaSetup } from "@/features/auth/admin-mfa-setup";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Administrator security | Zevunio" };

export default async function AdminMfaPage() {
  const context = await requireAuthenticatedUser("/admin/security/mfa");
  const { data: restrictions, error: restrictionError } = await context.supabase.rpc("my_active_restrictions");
  if (restrictionError) throw new Error("Current access information is unavailable.");
  if (restrictions?.some((restriction) => restriction.scope === "account_access")) redirect("/account/restricted");
  const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (error) throw new Error("Current administrator role could not be verified.");
  if (!roles?.some(({ role }) => role === "administrator")) redirect("/dashboard");
  return <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Privileged account protection</p>
    <h1 className="mt-2 text-3xl font-semibold text-brand-ink">Administrator multi-factor authentication</h1>
    <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">A verified authenticator code is required when administrator MFA enforcement is enabled. Setup secrets stay in this browser and are never sent to Zevunio application logs.</p>
    <AdminMfaSetup />
  </main>;
}
