import Link from "next/link";
import { Award, GraduationCap, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getCompletionStatus, getRecognition } from "@/features/ambassadors/server/recognition-data";
import { requestAmbassadorCompletionAction } from "@/features/ambassadors/recognition-actions";
import { RecognitionNavigation } from "@/features/ambassadors/components/recognition-navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Achievements | Zevunio" };

export default async function AmbassadorAchievementsPage(props: PageProps<"/ambassadors/achievements">) {
  const { supabase } = await requireStudentUser("/ambassadors/achievements");
  const params = await props.searchParams;
  const memberships = await getMyAmbassadorMemberships(supabase);
  const requested = typeof params.membership === "string" ? params.membership : "";
  const membership = memberships.find((item) => item.membership_id === requested) ?? memberships.find((item) => item.currently_authorized) ?? memberships[0];
  let recognition = null;
  let completion = null;
  if (membership) {
    try { [recognition, completion] = await Promise.all([getRecognition(supabase, membership.membership_id), getCompletionStatus(supabase, membership.membership_id)]); }
    catch { return <main className="mx-auto max-w-5xl space-y-5 px-4 py-8"><Card role="alert" className="p-6"><h1 className="text-2xl font-semibold text-brand-ink">Recognition information could not be loaded</h1><p className="mt-2 text-sm text-slate-600">No local progress was substituted. Refresh to retry.</p></Card></main>; }
  }
  const notice = typeof params.notice === "string" ? params.notice : null;
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <Link href={`/ambassadors/dashboard${membership ? `?membership=${membership.membership_id}` : ""}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-slate-600">← Ambassador workspace</Link>
    <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Reviewed recognition</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Achievements and programme completion</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Achievements rely on reviewed programme records. They are honorary and separate from Z Points, cash, academic credit, hiring, or admission.</p></header>
    <RecognitionNavigation current="/ambassadors/achievements"/>
    {notice && <p role="status" className="rounded-xl border border-brand-aqua bg-brand-pale px-4 py-3 text-sm text-brand-deep">{notice}</p>}
    {!membership ? <Card className="border-dashed p-6"><h2 className="font-semibold text-brand-ink">No ambassador membership yet</h2><p className="mt-2 text-sm text-slate-600">Recognition is available only through an approved Campus Ambassador programme membership.</p><Link href="/ambassadors/apply" className="mt-4 inline-flex min-h-10 items-center font-semibold text-brand-forest">Review programme applications</Link></Card> : <>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="text-sm font-semibold text-brand-ink">{membership.programme_name} · {membership.cohort_name}</p><p className="mt-1 text-xs text-slate-600">{membership.college_name} · membership {membership.status.replaceAll("_", " ")}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">Training module {membership.training_completed ? "completed" : "not completed"}</span></Card>
      {!recognition?.achievements_enabled ? <Card className="border-amber-200 bg-amber-50 p-5"><p className="flex items-center gap-2 font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-5"/>Achievement awards are currently disabled</p><p className="mt-2 text-sm leading-6 text-amber-900">The versioned criteria are prepared, but the administrator-controlled feature remains off until separately approved.</p></Card> : recognition.achievements.length === 0 ? <Card className="border-dashed p-6"><p className="text-sm text-slate-600">No reviewed achievements have been recorded yet. Approved training, qualified referrals, approved contributions, and completion review may qualify under the current policy.</p></Card> : <section aria-labelledby="achievement-list"><div className="flex items-center gap-2"><Award aria-hidden="true" className="size-5 text-brand-forest"/><h2 id="achievement-list" className="text-xl font-semibold text-brand-ink">Your achievement history</h2></div><div className="mt-3 grid gap-3 sm:grid-cols-2">{recognition.achievements.map((item)=><Card key={item.id} className="p-5"><div className="flex items-start gap-3"><span aria-hidden="true" className="rounded-xl bg-brand-pale p-3 text-brand-forest"><Award className="size-5"/></span><div><h3 className="font-semibold text-brand-ink">{item.title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{item.description}</p><p className="mt-3 text-xs font-semibold capitalize text-slate-500">{item.status} · reviewed {new Date(item.issued_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })} IST</p>{item.reason && <p className="mt-2 text-xs text-slate-500">Review context: {item.reason}</p>}</div></div></Card>)}</div></section>}
      {completion && <Card className="p-5"><div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-3 text-emerald-800"><GraduationCap aria-hidden="true" className="size-5"/></span><div className="flex-1"><h2 className="font-semibold text-brand-ink">Programme completion review</h2><p className="mt-1 text-sm leading-6 text-slate-600">Current policy requires {completion.minimum_approved_activities ?? "a configured number of"} distinct approved contribution activities. An administrator reviews the request. Completion is not automatic.</p><p className="mt-2 text-sm text-slate-700">Approved activities: {completion.approved_activities}{completion.minimum_approved_activities !== null ? ` / ${completion.minimum_approved_activities}` : ""}</p>{completion.completed_at && <p className="mt-2 text-sm font-semibold text-emerald-800">Programme completion approved · {new Date(completion.completed_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })} IST · policy v{completion.policy_version}</p>}
        {!completion.enabled ? <p className="mt-3 text-xs text-amber-800">Completion submissions are disabled while the feature gate is off.</p> : !completion.completed_at && (completion.minimum_approved_activities === null || completion.approved_activities < completion.minimum_approved_activities) ? <p className="mt-3 text-xs text-slate-500">The approved activity threshold has not been met.</p> : !completion.completed_at && <form action={requestAmbassadorCompletionAction} className="mt-4"><input type="hidden" name="membership_id" value={membership.membership_id}/><button className="min-h-10 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white">Request completion review</button></form>}
        {completion.reviews.length > 0 && <ul className="mt-4 space-y-2">{completion.reviews.map((review)=><li key={review.id} className="rounded-lg border border-slate-200 p-3"><p className="text-sm font-semibold capitalize">{review.status.replaceAll("_", " ")}</p>{review.feedback && <p className="mt-1 text-sm text-slate-600">{review.feedback}</p>}</li>)}</ul>}
      </div></div></Card>}
      <Link href={`/ambassadors/certificates?membership=${membership.membership_id}`} className="inline-flex min-h-10 items-center font-semibold text-brand-forest">View certificate requests and private downloads</Link>
    </>}
  </main>;
}
