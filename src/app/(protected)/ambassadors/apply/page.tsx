import Link from "next/link";
import { ArrowLeft, BadgeCheck, FileText } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { saveOrSubmitAmbassadorApplicationAction, withdrawAmbassadorApplicationAction } from "@/features/ambassadors/actions";
import {
  getAvailableAmbassadorCohorts,
  getMyAmbassadorApplications,
  getMyAmbassadorMemberships,
  type AmbassadorApplication,
  type AvailableAmbassadorCohort,
} from "@/features/ambassadors/server/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campus Ambassador application | Zevunio" };

const labels: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  shortlisted: "Shortlisted",
  changes_requested: "Changes requested",
  selected: "Selected",
  waitlisted: "Waitlisted",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

function ApplicationForm({ cohort, application }: { cohort: AvailableAmbassadorCohort; application?: AmbassadorApplication }) {
  const policyReady = Boolean(cohort.terms && cohort.conduct);
  return <form action={saveOrSubmitAmbassadorApplicationAction} className="mt-5 grid gap-4">
    <input type="hidden" name="cohort_id" value={cohort.cohort_id} />
    {application && <input type="hidden" name="application_id" value={application.application_id} />}
    {policyReady && <>
      <input type="hidden" name="terms_policy_id" value={cohort.terms!.id} />
      <input type="hidden" name="conduct_policy_id" value={cohort.conduct!.id} />
    </>}
    <label className="text-sm font-semibold">Why are you interested in this programme?
      <textarea name="motivation" maxLength={5000} rows={4} defaultValue={application?.motivation ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 p-3 font-normal" />
      <span className="mt-1 block text-xs font-normal text-slate-500">Drafts may be incomplete. At submission, each response must contain at least 50 characters.</span>
    </label>
    <label className="text-sm font-semibold">Share relevant leadership experience
      <textarea name="leadership_experience" maxLength={5000} rows={4} defaultValue={application?.leadership_experience ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 p-3 font-normal" />
    </label>
    <label className="text-sm font-semibold">How would you introduce useful Zevunio opportunities to your campus?
      <textarea name="campus_outreach_proposal" maxLength={5000} rows={4} defaultValue={application?.campus_outreach_proposal ?? ""} className="mt-1 block w-full rounded-xl border border-slate-300 p-3 font-normal" />
    </label>
    {policyReady && <section className="rounded-xl border border-slate-200 p-4" aria-labelledby={`policies-${cohort.cohort_id}`}>
      <h4 id={`policies-${cohort.cohort_id}`} className="font-semibold">Current programme policies</h4>
      <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold">{cohort.terms!.title} · version {cohort.terms!.version}</summary><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{cohort.terms!.body}</p></details>
      <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold">{cohort.conduct!.title} · version {cohort.conduct!.version}</summary><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{cohort.conduct!.body}</p></details>
      <label className="mt-4 flex items-start gap-3 text-sm"><input type="checkbox" name="accept_terms" value="yes" className="mt-1 size-4 accent-brand-primary" />I have read and accept the current terms.</label>
      <label className="mt-3 flex items-start gap-3 text-sm"><input type="checkbox" name="accept_conduct" value="yes" className="mt-1 size-4 accent-brand-primary" />I have read and accept the current conduct policy.</label>
    </section>}
    <div className="flex flex-wrap gap-2">
      <button name="intent" value="save" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold"><FileText aria-hidden="true" className="size-4" />Save draft</button>
      {policyReady && <button name="intent" value="submit" className="min-h-11 rounded-xl bg-brand-ink px-4 text-sm font-semibold text-white">Submit application</button>}
    </div>
  </form>;
}

export default async function CampusAmbassadorApplicationPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const { supabase } = await requireStudentUser("/ambassadors/apply");
  const [applications, cohorts, memberships] = await Promise.all([
    getMyAmbassadorApplications(supabase),
    getAvailableAmbassadorCohorts(supabase),
    getMyAmbassadorMemberships(supabase),
  ]);
  const notice = typeof params.notice === "string" ? params.notice.slice(0, 180) : "";
  return <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
    <Link href="/ambassadors" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4" />Campus Ambassador Program</Link>
    <header><p className="text-xs font-bold uppercase tracking-[0.15em] text-brand-primary-contrast">Student workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Your Campus Ambassador applications</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Your campus is taken from your current reviewer-approved student profile. Programme membership does not change your Zevunio account role.</p></header>
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}

    {memberships.length > 0 && <section aria-labelledby="memberships-heading"><h2 id="memberships-heading" className="mb-3 text-xl font-semibold">Programme membership</h2><div className="space-y-3">{memberships.map((membership) => <Card key={membership.membership_id} className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{membership.programme_name} · {membership.cohort_name}</h3><p className="mt-1 text-sm text-slate-600">Verified campus · {membership.college_name}</p></div><span className="rounded-full bg-brand-pale px-3 py-1 text-xs font-bold capitalize text-brand-deep">{membership.status.replaceAll("_", " ")}</span></div>
      <p className="mt-3 text-sm text-slate-600">Training {membership.training_completed ? "completed" : "pending"}. {membership.currently_authorized ? "Current programme access is active." : "Programme access is not currently active."}</p>
      {membership.permissions.length > 0 && <p className="mt-2 text-xs text-slate-500">Scoped permissions · {membership.permissions.map((permission) => permission.replaceAll("_", " ")).join(", ")}</p>}
      <p className="mt-2 text-xs text-slate-500">Programme dates {new Date(membership.starts_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}–{new Date(membership.ends_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })} IST</p>
    </Card>)}</div></section>}

    {applications.length > 0 && <section aria-labelledby="application-status-heading"><h2 id="application-status-heading" className="mb-3 text-xl font-semibold">Application status</h2><div className="space-y-4">{applications.map((application) => {
      const cohort = cohorts.find((item) => item.cohort_id === application.cohort_id);
      const editable = application.status === "draft" || application.status === "changes_requested";
      return <Card key={application.application_id} className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-semibold">{application.programme_name} · {application.cohort_name}</h3><p className="mt-1 text-sm text-slate-600">Verified campus · {application.college_name}</p></div><span className="rounded-full bg-brand-pale px-3 py-1 text-xs font-bold capitalize text-brand-deep">{labels[application.status] ?? application.status}</span></div>
        {application.latest_feedback && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-950"><span className="font-semibold">Reviewer feedback</span><br />{application.latest_feedback}</p>}
        {editable && cohort && <ApplicationForm cohort={cohort} application={application} />}
        {editable && !cohort && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">This application window is not currently open. Your saved responses remain available if the programme is reopened.</p>}
        {["submitted", "shortlisted", "changes_requested", "waitlisted"].includes(application.status) && <form action={withdrawAmbassadorApplicationAction} className="mt-5"><input type="hidden" name="application_id" value={application.application_id} /><button className="min-h-10 rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-800">Withdraw application</button></form>}
        <p className="mt-3 text-xs text-slate-500">Last updated {new Date(application.updated_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST</p>
      </Card>;
    })}</div></section>}

    {cohorts.length > 0 ? <section aria-labelledby="open-cohorts-heading"><h2 id="open-cohorts-heading" className="mb-3 text-xl font-semibold">Open for your verified campus</h2><div className="grid gap-4">{cohorts.map((cohort) => {
      if (applications.some((item) => item.cohort_id === cohort.cohort_id)) return null;
      return <Card key={cohort.cohort_id} className="p-5 sm:p-6"><h3 className="text-lg font-semibold">{cohort.programme_name} · {cohort.cohort_name}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{cohort.programme_description}</p><p className="mt-3 text-sm"><span className="font-semibold">Eligibility</span> · {cohort.eligibility_description || "Current verified student affiliation is required."}</p>
        <ApplicationForm cohort={cohort} />
        <p className="mt-3 text-xs text-slate-500">Application window closes {new Date(cohort.application_closes_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST.</p>
      </Card>;
    })}</div></section> : <Card className="border-dashed p-6"><BadgeCheck aria-hidden="true" className="size-6 text-slate-500" /><p className="mt-3 font-semibold">No applications are open for your account right now.</p><p className="mt-2 text-sm leading-6 text-slate-600">Applications require current student verification, a current approved institution and an open campus allocation. Your existing application history remains available above.</p></Card>}
    <Card className="bg-slate-50 p-4 text-sm leading-6 text-slate-600">Ambassador membership is a programme-specific relationship. It does not grant moderator, administrator, organiser or verification-reviewer access.</Card>
  </main>;
}
