import Link from "next/link";
import { ArrowRight, Building2, CircleHelp, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { verificationUploadsEnabled } from "@/features/verification/local-only";
import { VerificationUploadForm } from "@/features/verification/verification-upload-form";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import type { Database } from "@/types/database.types";

export const metadata = { title: "Organiser workspace" };
export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  not_submitted: "Evidence not submitted",
  pending_review: "Under review",
  approved: "Verified",
  rejected: "Needs an update",
  expired: "Expired",
  revoked: "Access restricted",
};

function tone(status: string): "neutral" | "success" | "warning" | "danger" {
  if (status === "approved") return "success";
  if (status === "revoked") return "danger";
  if (status === "not_submitted") return "neutral";
  return "warning";
}

function hasExpired(expiresAt: string | null) {
  return Boolean(expiresAt && Date.parse(expiresAt) <= Date.now());
}

export default async function OrganiserDashboardPage({ searchParams }: { searchParams: Promise<{ evidenceSubmitted?: string }> }) {
  const { supabase, userId } = await requireAuthenticatedUser("/organiser/dashboard");
  const { evidenceSubmitted } = await searchParams;
  const membershipsResult = await supabase.from("organisation_members").select("organisation_id, permission").eq("user_id", userId);
  if (membershipsResult.error) throw new Error("Organisation memberships could not be loaded.");
  const memberships = membershipsResult.data ?? [];
  const organisationIds = memberships.map(({ organisation_id }) => organisation_id);
  type OrganisationOverview = Pick<Database["public"]["Tables"]["organisations"]["Row"], "id" | "name" | "website_url">;
  type OrganisationVerificationOverview = Pick<Database["public"]["Tables"]["organiser_verifications"]["Row"], "organisation_id" | "status" | "expires_at" | "rejection_reason_code">;
  let organisations: OrganisationOverview[] = [];
  let verificationRows: OrganisationVerificationOverview[] = [];
  if (organisationIds.length > 0) {
    const [organisationsResult, verificationsResult] = await Promise.all([
      supabase.from("organisations").select("id, name, website_url").in("id", organisationIds),
      supabase.from("organiser_verifications").select("organisation_id, status, expires_at, rejection_reason_code").in("organisation_id", organisationIds),
    ]);
    if (organisationsResult.error || verificationsResult.error) {
      throw new Error("Organisation application details could not be loaded.");
    }
    organisations = organisationsResult.data ?? [];
    verificationRows = verificationsResult.data ?? [];
  }
  const verificationByOrganisation = new Map(verificationRows.map((verification) => [verification.organisation_id, verification]));
  const organisationById = new Map(organisations.map((organisation) => [organisation.id, organisation]));
  const ownApplications = memberships.map(({ organisation_id: id, permission }) => ({
    organisationId: id,
    permission,
    organisation: organisationById.get(id),
    verification: verificationByOrganisation.get(id),
  })).filter(({ organisation, verification }) => organisation && verification);
  const summaries = await Promise.all(ownApplications.map(async ({ organisationId }) => {
    const { data, error } = await supabase.rpc("get_organisation_opportunity_summary", { p_organisation_id: organisationId });
    if (error) throw new Error("Organisation opportunity statistics could not be loaded.");
    return [organisationId, data?.[0] ?? null] as const;
  }));
  const summaryByOrganisation = new Map(summaries);

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Organiser space</p>
      <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Your organisation workspace.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Manage your organisation, team and opportunity listings. Publishing is checked against current organisation verification and membership permissions.</p>
        </div>
        <Link className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl bg-brand-primary-contrast px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary sm:self-auto" href="/onboarding/organiser">New application <ArrowRight aria-hidden="true" className="size-4" /></Link>
      </div>
      {evidenceSubmitted === "1" && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">Organisation evidence is awaiting review.</p>}

      {ownApplications.length === 0 ? (
        <Card className="mt-8 rounded-[28px] border-dashed p-7 sm:p-10">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-pale text-brand-primary-contrast"><Building2 aria-hidden="true" className="size-6" /></span>
          <h2 className="mt-5 text-xl font-semibold text-brand-ink">No organisation applications yet</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">Create a workspace for a college, student club or organisation. You’ll remain a student account until an authorised review is complete.</p>
          <Link className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/onboarding/organiser">Start an application <ArrowRight aria-hidden="true" className="size-4" /></Link>
        </Card>
      ) : (
        <ul className="mt-8 grid gap-4">
          {ownApplications.map(({ organisationId, organisation, verification, permission }) => {
            if (!organisation || !verification) return null;
            const expired = verification.status === "approved" && hasExpired(verification.expires_at);
            const status = expired ? "expired" : verification.status;
            return (
              <li key={organisationId}>
                <Card className="rounded-[28px] p-5 sm:p-7">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="flex items-start gap-4">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-pale text-brand-primary-contrast"><Building2 aria-hidden="true" className="size-5" /></span>
                      <div><h2 className="font-semibold text-brand-ink">{organisation.name}</h2><p className="mt-1 break-all text-sm text-slate-500">{organisation.website_url ?? "No website provided"}</p></div>
                    </div>
                    <StatusBadge label={statusLabel[status] ?? "Not submitted"} tone={tone(status)} />
                  </div>
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="text-sm leading-6 text-slate-600">{status === "approved" ? "This organisation is currently approved. Authorised publishers can submit new listings for independent review; published edits also require review." : "Your application is not approved for publishing yet. You can update its public profile and prepare private drafts while verification is pending."}</p>
                    {status === "rejected" && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">Review the organisation application details before requesting another review.</p>}
                    {(() => {
                      const summary = summaryByOrganisation.get(organisationId);
                      return summary ? <dl aria-label={`${organisation.name} opportunity summary`} className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[["Published", summary.published_count], ["Drafts", summary.draft_count], ["In review", summary.pending_review_count], ["Closing in 7 days", summary.closing_soon_count]].map(([label, value]) => <div className="rounded-xl bg-slate-50 p-3" key={String(label)}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums text-brand-ink">{Number(value).toLocaleString("en-IN")}</dd></div>)}
                      </dl> : null;
                    })()}
                    <nav aria-label={`${organisation.name} workspace`} className="mt-5 flex flex-wrap gap-2">
                      <Link className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-ink hover:bg-slate-50" href={`/organiser/organisation?organisation=${organisationId}`}>Organisation profile</Link>
                      {(["owner", "admin", "publisher", "editor"].includes(permission)) && <Link className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/organiser/settings/notifications">Review notifications</Link>}
                      <Link className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-ink hover:bg-slate-50" href={`/organiser/opportunities?organisation=${organisationId}`}>Opportunities</Link>
                      <Link className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-ink hover:bg-slate-50" href={`/organiser/team?organisation=${organisationId}`}>Team</Link>
                      {status === "approved" && <Link className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-ink hover:bg-slate-50" href={`/organiser/analytics?organisation=${organisationId}`}>Analytics</Link>}
                    </nav>
                    {verificationUploadsEnabled() && ["owner", "admin"].includes(permission)
                      && ["not_submitted", "rejected", "expired"].includes(status)
                      && <VerificationUploadForm
                        endpoint={`/api/verification/organisations/${organisationId}`}
                        title="Submit organisation evidence"
                        description="Upload a clear image that supports the organisation application, such as an official club or institution record. Only authorised organisation owners and admins may submit it."
                        submitLabel="Send evidence for review"
                        successPath="/organiser/dashboard?evidenceSubmitted=1"
                      />}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary-contrast" /><span>Only authorised members can see organisation verification metadata. Membership and verification status are checked from the database on each request.</span></p>
      {!verificationUploadsEnabled() && <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-500"><CircleHelp aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>Evidence submission is available only in the local development environment; real document collection remains disabled.</span></p>}
    </div>
  );
}
