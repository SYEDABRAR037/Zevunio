import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, GraduationCap, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireAdministrator } from "@/features/auth/server/access";
import { RevokeStudentButton } from "@/features/admin/students/revoke-student-button";
import { parseAdminStudentDetails, type AdminStudentDetails, type ProfileFieldValue } from "@/features/admin/students/profile-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student profile · Administration" };

const verificationLabels: Record<string, string> = {
  not_submitted: "Not submitted",
  pending_review: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  expired: "Expired",
  revoked: "Revoked",
};

const missingFieldLabels: Record<string, string> = {
  full_name: "Full name",
  confirmed_email: "Confirmed email",
  verified_institution: "Reviewer-approved institution",
  verified_course: "Reviewer-approved course or degree",
  verified_specialisation: "Reviewer-approved branch or specialisation",
  academic_year: "Reviewer-approved academic year",
  graduation_year: "Expected completion year",
  adult_pilot_attestation: "Pilot eligibility confirmation",
  profile_photo: "Profile photograph",
  bio: "Biography",
  skill: "At least one skill",
  interest: "Interest or Explore Everything preference",
  linkedin_profile: "LinkedIn profile URL",
  instagram_profile: "Instagram profile URL",
  github_profile: "GitHub profile URL",
};

function date(value: string | null) {
  if (!value) return "—";
  const timestamp = new Date(value);
  if (!Number.isFinite(timestamp.getTime())) throw new Error("Unexpected date in administrator student profile response.");
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "S";
}

function Field({ label, value }: { label: string; value: ProfileFieldValue | undefined }) {
  let displayValue: string;
  if (value === null || value === undefined || value === "") displayValue = "Not provided yet.";
  else if (typeof value === "boolean") displayValue = value ? "Yes" : "No";
  else displayValue = String(value);

  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-brand-ink">{displayValue}</dd>
    </div>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-semibold text-brand-ink">{children}</h2>;
}

function ProfileSummary({ student, userId }: { student: AdminStudentDetails; userId: string }) {
  const fullName = student.account.full_name || "Student";
  return (
    <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        {student.personal.photo_available ? (
          <Image
            alt={`Profile photograph for ${fullName}`}
            className="size-16 rounded-full bg-violet-50 object-cover"
            height={64}
            width={64}
            unoptimized
            src={`/api/profile-photo?userId=${encodeURIComponent(userId)}`}
          />
        ) : (
          <div aria-label={`${initials(fullName)} avatar`} className="grid size-16 place-items-center rounded-full bg-violet-100 text-lg font-semibold text-brand-primary">
            {initials(fullName)}
          </div>
        )}
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Administrator view</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-brand-ink">{fullName}</h1>
          <p className="mt-1 text-sm text-slate-600">{student.account.email ?? "Email unavailable"}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          label={verificationLabels[student.verification.status] ?? student.verification.status}
          tone={student.verification.status === "approved" ? "success" : student.verification.status === "revoked" ? "danger" : "warning"}
        />
        <StatusBadge label={student.account.profile_complete ? "Profile complete" : "Profile incomplete"} tone={student.account.profile_complete ? "success" : "neutral"} />
      </div>
    </div>
  );
}

function AccountInformation({ student }: { student: AdminStudentDetails }) {
  return (
    <Card className="rounded-3xl p-5 sm:p-7">
      <SectionHeading>Account</SectionHeading>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Full name" value={student.account.full_name} />
        <Field label="Email" value={student.account.email} />
        <Field label="Email confirmed" value={student.account.email_confirmed_at ? "Confirmed" : "Unconfirmed"} />
        <Field label="Account status" value={student.account.account_status} />
        <Field label="Registered" value={date(student.account.registered_at)} />
        <Field label="Mandatory profile complete" value={student.account.profile_complete} />
      </dl>
      {!student.account.profile_complete && (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="missing-profile-fields-title" role="region">
          <h3 className="font-semibold text-amber-950" id="missing-profile-fields-title">Missing mandatory profile fields</h3>
          {student.missing_profile_fields.length > 0 ? (
            <ul className="mt-3 grid gap-2 text-sm text-amber-950 sm:grid-cols-2">
              {student.missing_profile_fields.map((field) => (
                <li className="flex items-start gap-2" key={field}>
                  <span aria-hidden="true" className="mt-1 size-1.5 shrink-0 rounded-full bg-amber-700" />
                  {missingFieldLabels[field] ?? `Profile field: ${field}`}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-amber-950">The profile is incomplete. Review account status and approved academic information.</p>
          )}
        </div>
      )}
    </Card>
  );
}

function AcademicInformation({ student }: { student: AdminStudentDetails }) {
  const claimed = student.academics.claimed;
  const approved = student.academics.approved;
  return (
    <Card className="rounded-3xl p-5 sm:p-7">
      <div className="flex items-center gap-2"><GraduationCap aria-hidden="true" className="size-5 text-brand-primary" /><SectionHeading>Academic information</SectionHeading></div>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">Student-provided claims</h3>
          <dl className="mt-3 grid gap-3">
            <Field label="Institution" value={claimed.institution} />
            <Field label="Institution type" value={claimed.institution_type} />
            <Field label="Institution location" value={[claimed.city, claimed.state].filter(Boolean).join(", ")} />
            <Field label="Course" value={claimed.course} />
            <Field label="Branch / stream" value={claimed.branch} />
            <Field label="Current year" value={claimed.academic_year} />
            <Field label="Expected completion" value={claimed.graduation_year} />
          </dl>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-emerald-800">Reviewer-approved snapshot</h3>
          <dl className="mt-3 grid gap-3">
            <Field label="Institution" value={approved.institution} />
            <Field label="Institution location" value={[approved.city, approved.state].filter(Boolean).join(", ")} />
            <Field label="Course" value={approved.course} />
            <Field label="Branch / stream" value={approved.branch} />
            <Field label="Current year" value={approved.academic_year} />
            <Field label="Expected completion" value={approved.graduation_year} />
            <Field label="Reverification required" value={approved.reverification_required} />
          </dl>
        </div>
      </div>
    </Card>
  );
}

const profileLinks = [
  ["linkedin", "LinkedIn"],
  ["instagram", "Instagram"],
  ["github", "GitHub"],
] as const;

function PersonalInformation({ student }: { student: AdminStudentDetails }) {
  const { personal } = student;
  const combinedInterests = [...personal.interests, ...personal.custom_interests];
  return (
    <Card className="rounded-3xl p-5 sm:p-7">
      <SectionHeading>Personal profile</SectionHeading>
      <h3 className="mt-5 text-sm font-semibold text-slate-700">Biography</h3>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{personal.bio?.trim() || "Not provided yet."}</p>

      <h3 className="mt-5 text-sm font-semibold text-slate-700">Skills</h3>
      {personal.skills.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {personal.skills.map((skill) => <li className="rounded-full bg-violet-50 px-3 py-1 text-xs text-violet-900" key={skill}>{skill}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-500">No skills added yet.</p>}

      <h3 className="mt-5 text-sm font-semibold text-slate-700">Self-reported interests</h3>
      {combinedInterests.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {combinedInterests.map((interest, index) => <li className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700" key={`${interest}-${index}`}>{interest}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-500">No interests selected yet.</p>}
      <p className="mt-2 text-xs text-slate-500">
        {personal.discovery.explore_everything ? "Explore Everything selected. Eligibility restrictions remain in effect." : "Explore Everything not selected."}
      </p>

      <h3 className="mt-5 text-sm font-semibold text-slate-700">Preferred opportunity types</h3>
      {personal.discovery.all_opportunity_types ? (
        <p className="mt-2 text-sm text-slate-600">All opportunity types.</p>
      ) : personal.opportunity_types.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {personal.opportunity_types.map((type) => <li className="rounded-full bg-violet-50 px-3 py-1 text-xs text-violet-900" key={type}>{type}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-500">No opportunity types selected yet.</p>}

      <h3 className="mt-5 text-sm font-semibold text-slate-700">Self-reported links</h3>
      <dl className="mt-2 grid gap-3 sm:grid-cols-2">
        {profileLinks.map(([key, label]) => {
          const value = personal.social[key];
          let hostname: string | null = null;
          if (value?.startsWith("https://")) {
            try {
              const destination = new URL(value);
              if (destination.protocol === "https:" && !destination.username && !destination.password) hostname = destination.hostname;
            } catch {
              hostname = null;
            }
          }
          return (
            <div key={key}>
              <dt className="text-xs font-medium text-slate-500">{label}</dt>
              <dd className="mt-1 text-sm">
                {hostname && value ? (
                  <a className="inline-flex items-center gap-1 font-medium text-brand-primary hover:underline" href={value} rel="noopener noreferrer nofollow" target="_blank">
                    {label}<span className="text-xs text-slate-500">{hostname}</span><ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </a>
                ) : <span className="text-slate-500">Not provided yet.</span>}
              </dd>
            </div>
          );
        })}
        <div>
          <dt className="text-xs font-medium text-slate-500">Portfolio</dt>
          <dd className="mt-1 text-sm text-slate-500">{personal.social.portfolio ? personal.social.portfolio : "Not provided."}</dd>
        </div>
      </dl>

      <h3 className="mt-5 text-sm font-semibold text-slate-700">Achievements</h3>
      {personal.social.achievements.length > 0 ? (
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">
          {personal.social.achievements.map((achievement, index) => <li key={`${achievement}-${index}`}>{achievement}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-500">No achievements added yet.</p>}
    </Card>
  );
}

function VerificationInformation({ student, userId }: { student: AdminStudentDetails; userId: string }) {
  const { verification } = student;
  return (
    <Card className="rounded-3xl p-5 sm:p-7">
      <div className="flex items-center gap-2"><ShieldCheck aria-hidden="true" className="size-5 text-brand-primary" /><SectionHeading>Verification and actions</SectionHeading></div>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Current status" value={verificationLabels[verification.status] ?? verification.status} />
        <Field label="Submitted" value={date(verification.submitted_at)} />
        <Field label="Reviewed / decided" value={date(verification.reviewed_at)} />
        <Field label="Expires" value={date(verification.expires_at)} />
        <Field label="Rejection code" value={verification.rejection_reason_code} />
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {verification.status === "approved" && <RevokeStudentButton name={student.account.full_name} userId={userId} />}
        <Link className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/admin/verifications">
          Open verification queue<ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="font-semibold text-brand-ink">Authorised verification history</h3>
        {verification.history.length > 0 ? (
          <ol className="mt-3 space-y-3">
            {verification.history.map((event, index) => {
              const from = typeof event.metadata.from === "string" ? event.metadata.from : "";
              const to = typeof event.metadata.to === "string" ? event.metadata.to : null;
              return (
                <li className="flex gap-3 text-sm" key={`${event.action}-${event.created_at}-${index}`}>
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-medium text-brand-ink">{to ? `${event.action}: ${from} → ${to}` : event.action}</p>
                    <p className="mt-1 text-xs text-slate-500">{date(event.created_at)}{event.actor_id ? ` · reviewer ${event.actor_id}` : ""}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : <p className="mt-3 text-sm text-slate-500">No previous verification activity.</p>}
      </div>
      <p className="mt-5 text-xs leading-5 text-slate-500">Identity evidence and raw document paths are intentionally excluded from this profile view. Short-retention document access remains within the separate reviewer workflow.</p>
    </Card>
  );
}

export default async function AdminStudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdministrator("/admin/students");
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();

  const { data, error } = await supabase.rpc("admin_student_profile", { p_user_id: id });
  if (error) throw new Error("The administrator student profile could not be loaded.", { cause: error });
  if (data === null) notFound();

  const student = parseAdminStudentDetails(data);
  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-brand-ink" href="/admin/students">
        <ArrowLeft aria-hidden="true" className="size-4" />Student directory
      </Link>
      <ProfileSummary student={student} userId={id} />
      <div className="mt-7 grid gap-5 lg:grid-cols-2">
        <AccountInformation student={student} />
        <AcademicInformation student={student} />
        <PersonalInformation student={student} />
        <VerificationInformation student={student} userId={id} />
      </div>
    </div>
  );
}
