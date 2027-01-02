import Link from "next/link";
import { ArrowLeft, ExternalLink, ListChecks } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAdministrator } from "@/features/auth/server/access";
import { getAdminAmbassadorProgrammes } from "@/features/ambassadors/server/data";
import { getAdminAmbassadorCampaigns, getAdminAmbassadorTaskAssignees, getAdminAmbassadorTaskReviews } from "@/features/ambassadors/server/workspace-data";
import { reviewAmbassadorTaskSubmissionAction } from "@/features/ambassadors/workspace-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ambassador contribution review" };
const uuid = (value: string | string[] | undefined) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : undefined;
const date = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) + " IST";

export default async function AdminAmbassadorReviewQueuePage(props: PageProps<"/admin/ambassadors/reviews">) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/reviews");
  const query = await props.searchParams;
  const campaignId = uuid(query.campaign);
  const cohortId = uuid(query.cohort);
  const collegeId = uuid(query.campus);
  const offset = Math.max(0, Math.min(100000, Number.parseInt(typeof query.offset === "string" ? query.offset : "0", 10) || 0));
  const [programmes, campaigns, assignees, queue] = await Promise.all([
    getAdminAmbassadorProgrammes(supabase), getAdminAmbassadorCampaigns(supabase),
    getAdminAmbassadorTaskAssignees(supabase), getAdminAmbassadorTaskReviews(supabase, { offset, campaignId, cohortId, collegeId }),
  ]);
  const colleges = [...new Map(assignees.rows.map((member) => [member.college_id, member.college_name])).entries()]
    .map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  const notice = typeof query.notice === "string" ? query.notice.slice(0, 180) : "";
  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
    <Link href="/admin/ambassadors/tasks" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Task assignments</Link>
    <header><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-forest"><ListChecks aria-hidden="true" className="size-4"/>Administrator review</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Contribution review queue</h1><p className="mt-2 text-sm leading-6 text-slate-600">Review the current submitted revision and record a student-facing decision. Private student content is visible only to authorised administrators.</p></header>
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
    <form method="get" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4"><label className="text-xs font-semibold">Campaign<select name="campaign" defaultValue={campaignId ?? ""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal"><option value="">All campaigns</option>{campaigns.rows.map((campaign) => <option key={campaign.campaign_id} value={campaign.campaign_id}>{campaign.title}</option>)}</select></label><label className="text-xs font-semibold">Cohort<select name="cohort" defaultValue={cohortId ?? ""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal"><option value="">All cohorts</option>{programmes.flatMap((programme) => programme.cohorts.map((cohort) => <option key={cohort.cohort_id} value={cohort.cohort_id}>{programme.name} · {cohort.name}</option>))}</select></label><label className="text-xs font-semibold">Campus<select name="campus" defaultValue={collegeId ?? ""} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal"><option value="">All campuses</option>{colleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}</select></label><button className="min-h-10 self-end rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white">Apply filters</button></form>
    <p className="text-sm text-slate-600">{queue.total} matching submissions · 25 per page.</p>
    {queue.rows.length === 0 ? <Card className="border-dashed p-7"><h2 className="font-semibold text-brand-ink">No submissions to review</h2><p className="mt-1 text-sm text-slate-600">When an eligible ambassador submits a task, it will appear here.</p></Card> : <div className="space-y-4">{queue.rows.map((review) => <Card key={review.submission_id} className="p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-forest">{review.category.replaceAll("_", " ")} · revision {review.revision}</p><h2 className="mt-1 text-xl font-semibold text-brand-ink">{review.task_title}</h2><p className="mt-1 text-sm text-slate-600">{review.student_name} · {review.college_name}{review.campaign_title ? ` · ${review.campaign_title}` : ""}</p></div><time className="text-xs text-slate-500">Submitted {date(review.submitted_at)}</time></div>
      {review.public_post_url && <p className="mt-4 break-all text-sm"><span className="font-semibold">Public post URL · </span><a href={review.public_post_url} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-9 items-center gap-1 text-brand-forest underline underline-offset-2">Open supplied link<ExternalLink aria-hidden="true" className="size-3.5"/><span className="sr-only">opens in a new tab</span></a></p>}
      <div className="mt-4 grid gap-3 md:grid-cols-3">{[["Summary",review.text_summary || "No summary provided."],["Aggregate attendance",review.attendance_count === null ? "Not provided" : String(review.attendance_count)],["Collaboration",review.collaboration_summary || "No collaboration summary provided."]].map(([label,value]) => <section key={label} className="rounded-lg bg-slate-50 p-3"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{value}</p></section>)}</div>
      <form action={reviewAmbassadorTaskSubmissionAction} className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-[220px_1fr_auto]"><input type="hidden" name="submission_id" value={review.submission_id}/><label className="text-xs font-semibold">Decision<select name="decision" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal"><option value="approved">Approve contribution</option><option value="changes_requested">Request changes</option><option value="rejected">Reject contribution</option></select></label><label className="text-xs font-semibold">Student-facing reason<textarea required name="reason" minLength={8} maxLength={2000} rows={2} className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal"/></label><button className="min-h-10 self-end rounded-lg bg-brand-ink px-3 text-sm font-semibold text-white">Record decision</button></form>
    </Card>)}</div>}
  </main>;
}
