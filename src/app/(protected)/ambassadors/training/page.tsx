import Link from "next/link";
import { ArrowLeft, BadgeCheck, BookOpenCheck, CircleCheck, CircleDashed } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getAmbassadorTraining } from "@/features/ambassadors/server/workspace-data";
import { completeAmbassadorTrainingModuleAction } from "@/features/ambassadors/workspace-actions";

export const metadata = { title: "Ambassador training" };
export const dynamic = "force-dynamic";

export default async function AmbassadorTrainingPage(props: PageProps<"/ambassadors/training">) {
  const { supabase } = await requireStudentUser("/ambassadors/training");
  const query = await props.searchParams;
  const membershipId = typeof query.membership === "string" ? query.membership : "";
  const memberships = await getMyAmbassadorMemberships(supabase);
  if (!memberships.some((item) => item.membership_id === membershipId && item.status === "training_pending")) {
    return <main className="mx-auto max-w-4xl"><Card className="p-6" role="status"><h1 className="text-xl font-semibold text-brand-ink">Training is not available</h1><p className="mt-2 text-sm text-slate-600">A selected, current Campus Ambassador membership is required to access programme training.</p><Link href="/ambassadors/dashboard" className="mt-4 inline-flex min-h-10 items-center gap-2 font-semibold text-brand-forest"><ArrowLeft aria-hidden="true" className="size-4"/>Back to workspace</Link></Card></main>;
  }
  let data;
  try { data = await getAmbassadorTraining(supabase, membershipId); }
  catch { return <main className="mx-auto max-w-4xl"><Card className="p-6" role="alert"><h1 className="text-xl font-semibold">Training could not be loaded</h1><p className="mt-2 text-sm text-slate-600">Refresh to retry. Your answers are checked and stored by the server.</p></Card></main>; }
  const completed = data.modules.filter((module) => module.status === "completed").length;
  const required = data.modules.filter((module) => module.required).length;
  return <main className="mx-auto max-w-4xl space-y-5"><header><Link href={`/ambassadors/dashboard?membership=${membershipId}`} className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Workspace</Link><p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Campus Ambassador onboarding</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Training centre</h1><p className="mt-2 text-sm leading-6 text-slate-600">Complete each required module and knowledge check. Programme staff review completion before activation. Knowledge-check answer keys stay server-side.</p><div className="mt-4 flex items-center gap-2 text-sm font-semibold text-brand-ink"><BookOpenCheck aria-hidden="true" className="size-4 text-brand-forest"/>{completed} of {required} required modules complete</div></header>
    {data.training_review_status === "approved" && <Card className="border-emerald-200 bg-emerald-50 p-4"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-900"><BadgeCheck aria-hidden="true" className="size-4"/>Training review approved. Programme staff may activate the membership.</p></Card>}
    {data.training_review_status === "changes_requested" && <Card className="border-amber-200 bg-amber-50 p-4" role="status"><p className="text-sm font-semibold text-amber-950">Training changes requested</p><p className="mt-1 text-sm leading-6 text-amber-900">Required modules have been reopened. Review the knowledge checks and submit the updated training for another administrator review.</p></Card>}
    {data.modules.map((module,index)=><Card key={`${module.module_key}-${module.version}`} className="p-5 sm:p-6"><div className="flex items-start gap-3"><span className="mt-0.5 text-brand-forest">{module.status === "completed"?<CircleCheck aria-hidden="true" className="size-5"/>:<CircleDashed aria-hidden="true" className="size-5"/>}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold text-brand-ink">{index+1}. {module.title}</h2>{module.required&&<span className="rounded-full bg-brand-pale px-2 py-0.5 text-xs font-semibold text-brand-deep">Required</span>}</div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{module.body}</p><p className="mt-2 text-xs text-slate-500">Progress: {module.status.replaceAll("_"," ")} · Attempts {module.attempts} · Best score {module.best_score}/{module.questions.length}</p>
      {module.status !== "completed" && <form action={completeAmbassadorTrainingModuleAction} className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><input type="hidden" name="membership_id" value={membershipId}/><input type="hidden" name="module_key" value={module.module_key}/><input type="hidden" name="question_count" value={module.questions.length}/>{module.questions.map((question,qIndex)=><fieldset key={`${module.module_key}-${qIndex}`} className="space-y-2"><legend className="text-sm font-semibold text-brand-ink">{question.prompt}</legend>{question.options.map((option,optionIndex)=><label key={option} className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 has-[:checked]:border-brand-aqua has-[:checked]:bg-brand-pale"><input required type="radio" name={`answer_${qIndex}`} value={optionIndex} className="size-4 accent-brand-primary"/>{option}</label>)}</fieldset>)}<button className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white">Submit knowledge check</button></form>}
      {module.status === "completed" && <p className="mt-4 text-sm font-semibold text-emerald-800">Module completed</p>}</div></div></Card>)}
    <Card className="border-slate-200 bg-slate-50 p-4"><p className="text-sm leading-6 text-slate-600">This training is a programme requirement. Completion does not verify additional skills, create global roles, or bypass current student verification.</p></Card>
  </main>;
}
