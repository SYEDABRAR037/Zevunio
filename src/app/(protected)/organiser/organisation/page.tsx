import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { OrganisationProfileForm } from "@/features/organiser/organisation-profile-form";
import { requireOrganisationWorkspace } from "@/features/organiser/access";

export const metadata = { title: "Organisation profile" };
export const dynamic = "force-dynamic";

export default async function OrganisationProfilePage({ searchParams }: { searchParams: Promise<{ organisation?: string }> }) {
  const { organisation } = await searchParams;
  const { supabase, workspace } = await requireOrganisationWorkspace(organisation, ["owner", "admin"], "/organiser/organisation");
  const { data: verification, error } = await supabase.from("organiser_verifications")
    .select("official_email,representative_name,representative_role").eq("organisation_id", workspace.id).maybeSingle();
  if (error) throw new Error("Organisation verification details could not be loaded.");
  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href="/organiser/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Organisation workspace</Link>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Organisation settings</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">{workspace.name}</h1><p className="mt-2 text-sm text-slate-600">Update your organisation’s public profile and review its current authority status.</p></div>
        <StatusBadge label={workspace.verificationStatus === "approved" ? "Approved organisation" : workspace.verificationStatus.replaceAll("_", " ")} tone={workspace.verificationStatus === "approved" ? "success" : "warning"} />
      </div>
      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-brand-pale bg-brand-pale/70 p-4 text-sm leading-6 text-slate-700"><Building2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-primary-contrast" /><p>Directory presence, an official website or an email address does not independently prove event authority. Verification and membership permissions are rechecked on every write.</p></div>
      <OrganisationProfileForm organisation={workspace} officialEmail={verification?.official_email ?? null} representativeName={verification?.representative_name ?? null} representativeRole={verification?.representative_role ?? null} canEdit />
    </div>
  );
}
