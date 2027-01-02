/* eslint-disable @next/next/no-img-element -- Protected image route must bypass Next's image optimizer/cache. */
import Link from "next/link";
import { ArrowLeft, Building2, GraduationCap, History, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireReviewer } from "@/features/verification/reviewer-access";
import { StudentReviewApprovalForm } from "@/features/verification/student-review-approval-form";
import {
  decideOrganisationVerification,
  decideStudentVerification,
  revokeOrganisationVerification,
  revokeStudentVerification,
} from "@/features/verification/review-actions";

export const metadata = { title: "Verification review" };
export const dynamic = "force-dynamic";

const rejectionReasons = [
  ["unreadable_document", "Image is unreadable"],
  ["details_mismatch", "Details do not match"],
  ["affiliation_unclear", "Affiliation is unclear"],
  ["duplicate_application", "Duplicate application"],
] as const;

function dateLabel(value: string | null) {
  return value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "Not available";
}

function studentAcademicYear(level: string | null, year: number | null) {
  if (level === "higher_secondary") return year === 1 ? "Class 11" : year === 2 ? "Class 12" : "Not supplied";
  if (year === null) return "Not supplied";
  const labels = ["", "1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year", "6th Year", "7th Year", "8th Year"];
  return labels[year] ?? `Year ${year}`;
}

function RejectionForm({ fieldName, fieldValue, action }: { fieldName: "userId" | "organisationId"; fieldValue: string; action: (data: FormData) => void | Promise<void> }) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <input name={fieldName} type="hidden" value={fieldValue} />
      <input name="decision" type="hidden" value="rejected" />
      <label className="grid gap-2 text-xs font-medium text-slate-600">
        Reason for rejection
        <select name="reasonCode" required className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
          <option value="">Choose a reason</option>
          {rejectionReasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <Button variant="secondary" type="submit">Reject request</Button>
    </form>
  );
}

export default async function VerificationReviewPage({ searchParams }: { searchParams: Promise<{ updated?: string; error?: string }> }) {
  const { supabase } = await requireReviewer();
  const [{ data: pendingStudents }, { data: pendingOrganisations }, { data: approvedStudents }, { data: approvedOrganisations }, { data: auditRows }] = await Promise.all([
    supabase.from("student_verifications").select("user_id, status, submitted_at, rejection_reason_code").eq("status", "pending_review").order("submitted_at", { ascending: true }).limit(100),
    supabase.from("organiser_verifications").select("organisation_id, status, submitted_at, rejection_reason_code, organisation_type, official_email, affiliated_college_id, representative_name").eq("status", "pending_review").order("submitted_at", { ascending: true }).limit(100),
    supabase.from("student_verifications").select("user_id, status, expires_at").eq("status", "approved").order("expires_at", { ascending: true }).limit(50),
    supabase.from("organiser_verifications").select("organisation_id, status, expires_at").eq("status", "approved").order("expires_at", { ascending: true }).limit(50),
    supabase.from("audit_logs").select("id, actor_id, action, entity_type, entity_id, metadata, created_at").in("action", ["verification.status_changed", "verification.academic_profile_changed", "verification.document_submitted"]).order("created_at", { ascending: false }).limit(40),
  ]);

  const studentIds = [...new Set([...(pendingStudents ?? []), ...(approvedStudents ?? [])].map(({ user_id }) => user_id))];
  const organisationIds = [...new Set([...(pendingOrganisations ?? []), ...(approvedOrganisations ?? [])].map(({ organisation_id }) => organisation_id))];
  const [profilesResult, studentProfilesResult, organisationsResult] = await Promise.all([
    studentIds.length ? supabase.from("profiles").select("user_id, display_name").in("user_id", studentIds) : Promise.resolve({ data: [] }),
    studentIds.length ? supabase.from("student_profiles").select("user_id, college_id, branch_id, course_id, education_level, academic_year, graduation_year, programme_duration_years, custom_course_name, custom_specialisation_name, custom_institution_name, custom_institution_type, custom_institution_state, custom_institution_city, custom_institution_website").in("user_id", studentIds) : Promise.resolve({ data: [] }),
    organisationIds.length ? supabase.from("organisations").select("id, name, website_url").in("id", organisationIds) : Promise.resolve({ data: [] }),
  ]);
  const collegeIds = [...new Set((studentProfilesResult.data ?? []).flatMap(({ college_id }) => college_id ? [college_id] : []))];
  const branchIds = [...new Set((studentProfilesResult.data ?? []).flatMap(({ branch_id }) => branch_id ? [branch_id] : []))];
  const courseIds = [...new Set((studentProfilesResult.data ?? []).flatMap(({ course_id }) => course_id ? [course_id] : []))];
  const [collegesResult, branchesResult, coursesResult] = await Promise.all([
    collegeIds.length ? supabase.from("colleges").select("id, name").in("id", collegeIds) : Promise.resolve({ data: [] }),
    branchIds.length ? supabase.from("academic_branches").select("id, name, is_course_legacy_alias").in("id", branchIds) : Promise.resolve({ data: [] }),
    courseIds.length ? supabase.from("academic_courses").select("id, name").in("id", courseIds) : Promise.resolve({ data: [] }),
  ]);
  const profileByUser = new Map((profilesResult.data ?? []).map((row) => [row.user_id, row]));
  const studentProfileByUser = new Map((studentProfilesResult.data ?? []).map((row) => [row.user_id, row]));
  const collegeById = new Map((collegesResult.data ?? []).map((row) => [row.id, row.name]));
  const branchById = new Map((branchesResult.data ?? []).map((row) => [row.id, row]));
  const courseById = new Map((coursesResult.data ?? []).map((row) => [row.id, row.name]));
  const organisationById = new Map((organisationsResult.data ?? []).map((row) => [row.id, row]));
  const { updated, error } = await searchParams;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/verification/status"><ArrowLeft aria-hidden="true" className="size-4" />Back to verification status</Link>
        <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/admin/college-requests"><Building2 aria-hidden="true" className="size-4" />Institution requests</Link>
      </div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Restricted reviewer access</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Verification review</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Review only the submitted evidence and profile details needed to confirm affiliation. Every decision is checked against your current database role and recorded without document contents.</p>
      {updated && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">The verification decision was saved.</p>}
      {error && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">The action could not be completed. The request may have changed; refresh the queue and try again.</p>}

      <section className="mt-8" aria-labelledby="students-heading">
        <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><GraduationCap aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink" id="students-heading">Student applications</h2><p className="text-sm text-slate-600">{pendingStudents?.length ?? 0} waiting for review</p></div></div>
        {!pendingStudents?.length ? <Card className="rounded-2xl border-dashed p-6 text-sm text-slate-600">No student requests are waiting for review.</Card> : <ul className="grid gap-4">{pendingStudents.map((verification) => {
          const profile = profileByUser.get(verification.user_id);
          const academic = studentProfileByUser.get(verification.user_id);
          const collegeName = academic?.college_id ? collegeById.get(academic.college_id) : null;
          const branch = academic?.branch_id ? branchById.get(academic.branch_id) : null;
          const branchName = branch && !branch.is_course_legacy_alias ? branch.name : null;
          const courseName = academic?.custom_course_name || (academic?.course_id ? courseById.get(academic.course_id) : null);
          const institutionName = academic?.custom_institution_name || (academic?.college_id ? collegeName : null);
          const needsInstitutionAssociation = !academic?.college_id && Boolean(academic?.custom_institution_name);
          return <li key={verification.user_id}><Card className="rounded-2xl p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><h3 className="font-semibold text-brand-ink">{profile?.display_name ?? "Student account"}</h3><p className="mt-1 text-sm text-slate-600">Submitted {dateLabel(verification.submitted_at)}</p></div><span className="rounded-full bg-brand-pale px-3 py-1 text-xs font-semibold text-brand-forest">Pending review</span></div>
            <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-xs text-slate-600">{needsInstitutionAssociation ? "Student-entered institution · unverified" : "Institution"}</dt><dd className="mt-1 font-medium text-brand-ink">{institutionName ?? "Not supplied"}</dd></div>
              {needsInstitutionAssociation && <><div><dt className="text-xs text-slate-600">Institution type</dt><dd className="mt-1 font-medium text-brand-ink">{academic?.custom_institution_type?.replaceAll("_", " ") ?? "Not supplied"}</dd></div><div><dt className="text-xs text-slate-600">City and state</dt><dd className="mt-1 font-medium text-brand-ink">{[academic?.custom_institution_city, academic?.custom_institution_state].filter(Boolean).join(", ") || "Not supplied"}</dd></div></>}
              {needsInstitutionAssociation && academic?.custom_institution_website && <div><dt className="text-xs text-slate-600">Student-provided website · unverified</dt><dd className="mt-1 break-all font-medium text-brand-ink">{academic.custom_institution_website}</dd></div>}
              <div><dt className="text-xs text-slate-600">Course or stream</dt><dd className="mt-1 font-medium text-brand-ink">{courseName ?? "Not supplied"}</dd></div>
              <div><dt className="text-xs text-slate-600">Branch or specialisation</dt><dd className="mt-1 font-medium text-brand-ink">{academic?.custom_specialisation_name || branchName || "Not supplied"}</dd></div>
              <div><dt className="text-xs text-slate-600">Current class or academic year</dt><dd className="mt-1 font-medium text-brand-ink">{studentAcademicYear(academic?.education_level ?? null, academic?.academic_year ?? null)}</dd></div>
              <div><dt className="text-xs text-slate-600">Expected {academic?.education_level === "higher_secondary" ? "completion" : "graduation"}</dt><dd className="mt-1 font-medium text-brand-ink">{academic?.graduation_year ?? "Not supplied"}</dd></div>
              {academic?.programme_duration_years && <div><dt className="text-xs text-slate-600">Claimed programme duration</dt><dd className="mt-1 font-medium text-brand-ink">{academic.programme_duration_years} years</dd></div>}
            </dl>
            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50"><img className="max-h-[34rem] w-full object-contain" src={`/api/admin/verifications/student/${verification.user_id}/document`} alt={`Private verification evidence submitted by ${profile?.display_name ?? "a student"}`} /></div>
            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5"><StudentReviewApprovalForm action={decideStudentVerification} requiresAssociation={needsInstitutionAssociation} userId={verification.user_id} />
              <RejectionForm fieldName="userId" fieldValue={verification.user_id} action={decideStudentVerification} />
            </div>
          </Card></li>;
        })}</ul>}
      </section>

      <section className="mt-10" aria-labelledby="organisations-heading">
        <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-slate-100 text-brand-ink"><Building2 aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink" id="organisations-heading">Organisation applications</h2><p className="text-sm text-slate-600">{pendingOrganisations?.length ?? 0} waiting for review</p></div></div>
        {!pendingOrganisations?.length ? <Card className="rounded-2xl border-dashed p-6 text-sm text-slate-600">No organisation evidence is waiting for review.</Card> : <ul className="grid gap-4">{pendingOrganisations.map((verification) => {
          const organisation = organisationById.get(verification.organisation_id);
          return <li key={verification.organisation_id}><Card className="rounded-2xl p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><h3 className="font-semibold text-brand-ink">{organisation?.name ?? "Organisation application"}</h3>{organisation?.website_url && <p className="mt-1 break-all text-sm text-slate-600">{organisation.website_url}</p>}<p className="mt-1 text-sm text-slate-600">Submitted {dateLabel(verification.submitted_at)}</p></div><span className="rounded-full bg-brand-pale px-3 py-1 text-xs font-semibold text-brand-forest">Pending review</span></div>
            <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-xs text-slate-600">Organisation type</dt><dd className="mt-1 font-medium text-brand-ink">{verification.organisation_type ?? "Not supplied"}</dd></div><div><dt className="text-xs text-slate-600">Official contact</dt><dd className="mt-1 break-all font-medium text-brand-ink">{verification.official_email ?? "Not supplied"}</dd></div><div><dt className="text-xs text-slate-600">Affiliated college</dt><dd className="mt-1 font-medium text-brand-ink">{verification.affiliated_college_id ? collegeById.get(verification.affiliated_college_id) ?? "Not listed" : "Not supplied"}</dd></div><div><dt className="text-xs text-slate-600">Representative</dt><dd className="mt-1 font-medium text-brand-ink">{verification.representative_name ?? "Not supplied"}</dd></div></dl>
            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50"><img className="max-h-[34rem] w-full object-contain" src={`/api/admin/verifications/organisation/${verification.organisation_id}/document`} alt={`Private verification evidence submitted for ${organisation?.name ?? "an organisation"}`} /></div>
            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5"><form action={decideOrganisationVerification} className="flex justify-end"><input name="organisationId" type="hidden" value={verification.organisation_id} /><input name="decision" type="hidden" value="approved" /><Button type="submit"><ShieldCheck aria-hidden="true" className="size-4" />Approve for one year</Button></form>
              <RejectionForm fieldName="organisationId" fieldValue={verification.organisation_id} action={decideOrganisationVerification} />
            </div>
          </Card></li>;
        })}</ul>}
      </section>

      <section className="mt-10" aria-labelledby="approved-heading">
        <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><ShieldCheck aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink" id="approved-heading">Current approvals</h2><p className="text-sm text-slate-600">Revoke an approval if the affiliation is no longer valid.</p></div></div>
        <Card className="rounded-2xl p-2 sm:p-4"><ul className="divide-y divide-slate-100">{(approvedStudents ?? []).map((verification) => <li className="flex flex-col justify-between gap-3 p-3 sm:flex-row sm:items-center" key={verification.user_id}><div><p className="font-medium text-brand-ink">{profileByUser.get(verification.user_id)?.display_name ?? "Student account"}</p><p className="mt-1 text-xs text-slate-600">Student approval · expires {dateLabel(verification.expires_at)}</p></div><form action={revokeStudentVerification}><input name="userId" type="hidden" value={verification.user_id} /><Button variant="danger" type="submit">Revoke student approval</Button></form></li>)}
          {(approvedOrganisations ?? []).map((verification) => <li className="flex flex-col justify-between gap-3 p-3 sm:flex-row sm:items-center" key={verification.organisation_id}><div><p className="font-medium text-brand-ink">{organisationById.get(verification.organisation_id)?.name ?? "Organisation application"}</p><p className="mt-1 text-xs text-slate-600">Organisation approval · expires {dateLabel(verification.expires_at)}</p></div><form action={revokeOrganisationVerification}><input name="organisationId" type="hidden" value={verification.organisation_id} /><Button variant="danger" type="submit">Revoke organisation approval</Button></form></li>)}
          {!approvedStudents?.length && !approvedOrganisations?.length && <li className="p-4 text-sm text-slate-600">No active approvals are available for this review list.</li>}
        </ul></Card>
      </section>

      <section className="mt-10" aria-labelledby="history-heading">
        <div className="mb-4 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-slate-100 text-slate-700"><History aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink" id="history-heading">Recent review history</h2><p className="text-sm text-slate-600">Redacted audit events; document paths and contents are not logged.</p></div></div>
        <Card className="overflow-hidden rounded-2xl"><div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-left text-sm"><thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3">Action</th><th className="px-4 py-3">Record</th><th className="px-4 py-3">Reviewer</th><th className="px-4 py-3">Time</th></tr></thead><tbody className="divide-y divide-slate-100">{(auditRows ?? []).map((row) => <tr key={row.id}><td className="px-4 py-3 text-brand-ink">{row.action.replaceAll("_", " ").replaceAll(".", " · ")}</td><td className="px-4 py-3 text-slate-600">{row.entity_type === "student_verifications" ? "Student" : row.entity_type === "organiser_verifications" ? "Organisation" : row.entity_type}</td><td className="px-4 py-3 text-slate-600">{row.actor_id ? `${row.actor_id.slice(0, 8)}…` : "System"}</td><td className="px-4 py-3 text-slate-600">{dateLabel(row.created_at)}</td></tr>)}
          {!auditRows?.length && <tr><td className="px-4 py-4 text-slate-600" colSpan={4}>No review history yet.</td></tr>}
        </tbody></table></div></Card>
      </section>
    </div>
  );
}
