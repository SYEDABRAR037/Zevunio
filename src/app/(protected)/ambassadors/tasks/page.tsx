import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleCheck, Clock3, ListTodo } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getAmbassadorTasks } from "@/features/ambassadors/server/workspace-data";

export const metadata = { title: "Ambassador tasks" };
export const dynamic = "force-dynamic";
const date = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) + " IST";

export default async function AmbassadorTasksPage(props: PageProps<"/ambassadors/tasks">) {
  const { supabase } = await requireStudentUser("/ambassadors/tasks");
  const query = await props.searchParams;
  const memberships = await getMyAmbassadorMemberships(supabase);
  const selected = typeof query.membership === "string" ? memberships.find((item) => item.membership_id === query.membership) : memberships.find((item) => item.currently_authorized);
  if (!selected?.currently_authorized) return <main className="mx-auto max-w-4xl"><Card className="p-6"><h1 className="text-2xl font-semibold text-brand-ink">Task access is unavailable</h1><p className="mt-2 text-sm leading-6 text-slate-600">A current active Campus Ambassador membership is required to see assigned tasks.</p><Link href="/ambassadors/dashboard" className="mt-4 inline-flex min-h-10 items-center gap-2 font-semibold text-brand-forest"><ArrowLeft aria-hidden="true" className="size-4"/>Workspace</Link></Card></main>;
  let data;
  try { data = await getAmbassadorTasks(supabase, selected.membership_id); }
  catch { return <main className="mx-auto max-w-4xl"><Card role="alert" className="p-6"><h1 className="text-xl font-semibold">Tasks could not be loaded</h1><p className="mt-2 text-sm text-slate-600">Refresh to retry. The server checks membership and task assignment before returning records.</p></Card></main>; }
  return <main className="mx-auto max-w-5xl space-y-5"><header><Link href={`/ambassadors/dashboard?membership=${selected.membership_id}`} className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Workspace</Link><p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Assigned work</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Tasks and missions</h1><p className="mt-2 text-sm text-slate-600">Only assigned work appears here. Evidence stays text-based or a public post link. Zevunio does not fetch submitted URLs.</p></header>
    {data.rows.length===0?<Card className="border-dashed p-7"><ListTodo aria-hidden="true" className="size-5 text-slate-500"/><h2 className="mt-3 font-semibold text-brand-ink">No assigned tasks</h2><p className="mt-1 text-sm text-slate-600">There is no active work assigned to this membership right now.</p></Card>:<div className="space-y-3">{data.rows.map((task)=><Card key={task.assignment_id} className="p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-forest">{task.category.replaceAll("_"," ")}</p><h2 className="mt-1 text-lg font-semibold text-brand-ink">{task.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{task.description}</p></div><span className="inline-flex min-h-8 items-center gap-2 self-start rounded-full bg-slate-100 px-3 text-xs font-semibold capitalize text-slate-700">{task.status === "approved"?<CircleCheck aria-hidden="true" className="size-4 text-emerald-700"/>:<Clock3 aria-hidden="true" className="size-4"/>}{task.status.replaceAll("_"," ")}</span></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3"><p className="text-sm text-slate-600">Due {date(task.due_at)} · estimated {task.estimated_minutes} minutes{task.submission_status?` · latest submission ${task.submission_status.replaceAll("_"," ")}`:""}</p><Link href={`/ambassadors/tasks/${task.assignment_id}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white">Open task<ArrowRight aria-hidden="true" className="size-4"/></Link></div></Card>)}</div>}
    {data.total>25&&<nav aria-label="Task pages" className="flex justify-end gap-2"><Link href={`/ambassadors/tasks?membership=${selected.membership_id}&offset=${Math.max(0,Number(query.offset??0)-25)}`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold">Previous</Link><Link href={`/ambassadors/tasks?membership=${selected.membership_id}&offset=${Number(query.offset??0)+25}`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold">Next</Link></nav>}
  </main>;
}
