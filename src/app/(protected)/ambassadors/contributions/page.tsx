import Link from "next/link";
import { ArrowLeft, History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getAmbassadorTasks } from "@/features/ambassadors/server/workspace-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ambassador contribution history" };

export default async function AmbassadorContributionHistoryPage(props: PageProps<"/ambassadors/contributions">) {
  const { supabase } = await requireStudentUser("/ambassadors/contributions");
  const query = await props.searchParams;
  const memberships = await getMyAmbassadorMemberships(supabase);
  const member = typeof query.membership === "string" ? memberships.find((item) => item.membership_id === query.membership) : memberships.find((item) => item.currently_authorized);
  if (!member?.currently_authorized) return <main className="mx-auto max-w-4xl"><Card className="p-6"><h1 className="text-2xl font-semibold">Contribution history is unavailable</h1><p className="mt-2 text-sm text-slate-600">Only current active ambassadors can review contribution history.</p></Card></main>;
  const tasks = await getAmbassadorTasks(supabase, member.membership_id);
  return <main className="mx-auto max-w-5xl space-y-5"><Link href={`/ambassadors/dashboard?membership=${member.membership_id}`} className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Workspace</Link><header><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Private activity</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Contribution history</h1><p className="mt-2 text-sm leading-6 text-slate-600">This view reflects assigned task state from the database. It does not calculate referrals, reach or an Impact Score.</p></header>{tasks.rows.length===0?<Card className="border-dashed p-6"><History aria-hidden="true" className="size-5 text-slate-500"/><p className="mt-3 text-sm text-slate-600">No assigned or reviewed contributions yet.</p></Card>:<div className="space-y-3">{tasks.rows.map((task)=><Card key={task.assignment_id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-brand-ink">{task.title}</h2><p className="mt-1 text-xs capitalize text-slate-500">{task.category.replaceAll("_"," ")}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">{(task.submission_status??task.status).replaceAll("_"," ")}</span></div><p className="mt-3 text-sm text-slate-600">{task.text_summary||"No text summary was submitted."}</p><Link href={`/ambassadors/tasks/${task.assignment_id}`} className="mt-3 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-brand-forest">View assignment</Link></Card>)}</div>}</main>;
}
