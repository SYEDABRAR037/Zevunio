import Link from "next/link";
import { ArrowRight, Building2, CircleHelp, GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { verificationUploadsEnabled } from "@/features/verification/local-only";
import { VerificationUploadForm } from "@/features/verification/verification-upload-form";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export const metadata = { title: "Verification status" };
export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  not_submitted: "Not submitted",
  pending_review: "Under review",
  approved: "Verified",
  rejected: "Needs an update",
  expired: "Expired",
  revoked: "Access restricted",
  reverification_required: "Reverification required",
};

function effectiveStatus(status: string, expiresAt: string | null, reverificationRequired = false) {
  if (reverificationRequired) return "reverification_required";
  if (status === "approved" && expiresAt && Date.parse(expiresAt) <= Date.now()) return "expired";
  return status;
}

function toneFor(status: string): "neutral" | "success" | "warning" | "danger" {
  if (status === "approved") return "success";
  if (status === "revoked") return "danger";
  if (status === "not_submitted") return "neutral";
  return "warning";
}

function formatDate(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value));
}

function rejectionCopy(code: string | null) {
  if (!code) return "A reviewer left a note for this application. Contact support if you need more context.";
  const reasons: Record<string, string> = {
    unreadable_document: "The submitted evidence could not be read. A clear, current college ID is required.",
    details_mismatch: "The submitted details did not match the application. Review your profile before resubmitting.",
    affiliation_unclear: "The college affiliation could not be confirmed. Add accurate institution details before resubmitting.",
    duplicate_application: "This appears to duplicate another application. Review the existing application before continuing.",
  };
  return reasons[code] ?? "A reviewer could not confirm these details. Review your information before resubmitting.";
}

export default async function VerificationStatusPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const { supabase, userId } = await requireAuthenticatedUser("/verification/status");
  const { submitted } = await searchParams;
  const [verificationResult, studentResult, membershipsResult, rolesResult] = await Promise.all([
    supabase.from("student_verifications").select("status, submitted_at, reviewed_at, expires_at, rejection_reason_code").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profiles").select("college_id, branch_id, course_id, custom_institution_name, custom_institution_type, custom_institution_state, custom_institution_city, academic_year, graduation_year, adult_pilot_attested_at, adult_pilot_policy_version, academic_reverification_required_at").eq("user_id", userId).maybeSingle(),
    supabase.from("organisation_members").select("organisation_id, permission").eq("user_id", userId),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  const memberships = membershipsResult.data ?? [];
  const organisationIds = memberships.map(({ organisation_id }) => organisation_id);
  const [organisationsResult, organiserVerificationResult] = organisationIds.length > 0
    ? await Promise.all([
      supabase.from("organisations").select("id, name, website_url").in("id", organisationIds),
      supabase.from("organiser_verifications").select("organisation_id, status, submitted_at, reviewed_at, expires_at, rejection_reason_code").in("organisation_id", organisationIds),
    ])
    : [{ data: [] }, { data: [] }];
  const organisationNames = new Map((organisationsResult.data ?? []).map(({ id, name }) => [id, name]));
  const organiserStatuses = organiserVerificationResult.data ?? [];
  const studentStatus = effectiveStatus(
    verificationResult.data?.status ?? "not_submitted",
    verificationResult.data?.expires_at ?? null,
    Boolean(studentResult.data?.academic_reverification_required_at),
  );
  const hasInstitutionClaim = Boolean(studentResult.data?.college_id || (studentResult.data?.custom_institution_name
    && studentResult.data.custom_institution_type && studentResult.data.custom_institution_state && studentResult.data.custom_institution_city));
  const canSubmitStudentEvidence = verificationUploadsEnabled()
    && Boolean(hasInstitutionClaim && (studentResult.data?.course_id || studentResult.data?.branch_id)
      && studentResult.data.graduation_year && studentResult.data.adult_pilot_attested_at
      && studentResult.data.adult_pilot_policy_version === "adult-only-pilot-v1")
    && ["not_submitted", "rejected", "expired", "reverification_required"].includes(studentStatus);
  const isReviewer = (rolesResult.data ?? []).some(({ role }) => role === "moderator" || role === "administrator");
  const isStudent = (rolesResult.data ?? []).some(({ role }) => role === "student");
  const { data: completionData } = isStudent ? await supabase.rpc("student_profile_completion") : { data: null };
  const profileComplete = Boolean((completionData as { complete?: boolean } | null)?.complete);

  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Trust and safety</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Verification status</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">A person reviews each request. Private evidence stays in restricted storage and document paths are never sent to your browser.</p>
      {submitted === "1" && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">Your verification request is awaiting review.</p>}

      <div className="mt-8 grid gap-5">
        <Card className="rounded-[28px] p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-violet-100 text-brand-primary"><GraduationCap aria-hidden="true" className="size-5" /></span>
              <div>
                <h2 className="font-semibold text-brand-ink">Student affiliation</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">Institution verification unlocks protected opportunity discovery when your profile is complete and current.</p>
              </div>
            </div>
            <StatusBadge label={statusLabel[studentStatus] ?? "Not submitted"} tone={toneFor(studentStatus)} />
          </div>
          <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
            <div><dt className="text-xs font-medium text-slate-500">Submitted</dt><dd className="mt-1 text-brand-ink">{formatDate(verificationResult.data?.submitted_at ?? null) ?? "Not yet submitted"}</dd></div>
            <div><dt className="text-xs font-medium text-slate-500">Reviewed</dt><dd className="mt-1 text-brand-ink">{formatDate(verificationResult.data?.reviewed_at ?? null) ?? "Not yet reviewed"}</dd></div>
          </dl>
          {studentResult.data?.academic_reverification_required_at && <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950" role="status">Your academic profile changed after its last review. Opportunity access is paused until the updated affiliation is reviewed.</p>}
          {verificationResult.data?.status === "rejected" && <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">{rejectionCopy(verificationResult.data.rejection_reason_code)}</p>}
          {studentStatus === "approved" && <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950" role="status">
            <h3 className="font-semibold">You’re verified!</h3>
            <p className="mt-2 text-sm leading-6">Your student affiliation has been approved. Complete your profile to start exploring opportunities on Zevunio.</p>
            <p className="mt-2 text-xs">Verification is current through {formatDate(verificationResult.data?.expires_at ?? null) ?? "the recorded expiry date"}.</p>
            <Link className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700" href={profileComplete ? "/dashboard" : "/profile/complete"}>
              {profileComplete ? "Continue to dashboard" : "Complete your profile"}<ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>}
          {studentStatus === "not_submitted" && !canSubmitStudentEvidence && <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">Complete your student profile before submitting evidence.</p>}
          {canSubmitStudentEvidence && <VerificationUploadForm
            endpoint="/api/verification/student"
            title={studentStatus === "not_submitted" ? "Submit student evidence" : "Submit updated evidence"}
            description="Upload a clear image of your current school, junior college or higher-education student ID. We use it only to confirm your affiliation. It is private and scheduled for deletion under the provisional retention window."
            submitLabel="Send for manual review"
            successPath="/verification/status?submitted=1"
          />}
          {studentStatus === "pending_review" && <p className="mt-5 rounded-xl border border-violet-100 bg-violet-50 px-4 py-3 text-sm leading-6 text-violet-950" role="status">Your request is in the manual review queue. You will see an updated status here after a decision.</p>}
          <div className="mt-5"><Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary hover:text-violet-800" href="/onboarding/student">Review student profile <ArrowRight aria-hidden="true" className="size-4" /></Link></div>
        </Card>

        <Card className="rounded-[28px] p-5 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-slate-100 text-brand-ink"><Building2 aria-hidden="true" className="size-5" /></span>
            <div>
              <h2 className="font-semibold text-brand-ink">Organiser applications</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">Approved organisations can use publishing capabilities in a later workflow.</p>
            </div>
          </div>
          {organiserStatuses.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-600">
              <p>No organisation application yet.</p>
              <Link className="mt-3 inline-flex min-h-10 items-center gap-2 font-semibold text-brand-primary hover:text-violet-800" href="/onboarding/organiser">Start organiser setup <ArrowRight aria-hidden="true" className="size-4" /></Link>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
              {organiserStatuses.map((verification) => {
                const status = effectiveStatus(verification.status, verification.expires_at);
                return <li className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center" key={verification.organisation_id}>
                  <div><p className="font-medium text-brand-ink">{organisationNames.get(verification.organisation_id) ?? "Organisation application"}</p><p className="mt-1 text-xs text-slate-500">Submitted {formatDate(verification.submitted_at) ?? "not yet submitted"}</p>
                    {status === "rejected" && <p className="mt-2 max-w-xl text-sm leading-5 text-amber-900">{rejectionCopy(verification.rejection_reason_code)}</p>}
                  </div>
                  <StatusBadge label={statusLabel[status] ?? "Not submitted"} tone={toneFor(status)} />
                </li>;
              })}
            </ul>
          )}
        </Card>
      </div>

      {isReviewer && <div className="mt-6"><Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary hover:text-violet-800" href="/admin/verifications">Open verification review queue <ArrowRight aria-hidden="true" className="size-4" /></Link></div>}
      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-slate-500"><CircleHelp aria-hidden="true" className="mt-0.5 size-4 shrink-0" />This pilot’s adult-only acknowledgement and document-retention defaults are provisional and require privacy review before production. Local development accepts synthetic test images only; production uploads remain disabled.</p>
    </div>
  );
}
