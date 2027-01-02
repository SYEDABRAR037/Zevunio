import Link from "next/link";
import { Bell, CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { archiveNotification, markAllNotificationsRead, markNotificationRead } from "@/features/notifications/actions";

const kinds = ["deadline_reminder", "event_reminder", "opportunity_alert", "opportunity_update", "verification_update", "submission_update", "system"] as const;
const labels: Record<(typeof kinds)[number], string> = {
  deadline_reminder: "Deadline reminders", event_reminder: "Event reminders", opportunity_alert: "Opportunity alerts",
  opportunity_update: "Opportunity updates", verification_update: "Verification", submission_update: "Submissions", system: "Account and safety",
};
const timeLabel = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value));

export const dynamic = "force-dynamic";

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ filter?: string; kind?: string; page?: string; error?: string; updated?: string }> }) {
  const { supabase, userId } = await requireAuthenticatedUser("/notifications");
  const params = await searchParams;
  const page = Math.max(1, Math.min(500, Number.isInteger(Number(params.page)) ? Number(params.page) : 1));
  const kind = kinds.includes(params.kind as (typeof kinds)[number]) ? params.kind as (typeof kinds)[number] : null;
  const unreadOnly = params.filter === "unread";
  const pageSize = 20;
  let query = supabase.from("notifications").select("id,kind,title,body,created_at,read_at,target_path", { count: "exact" })
    .eq("user_id", userId).is("archived_at", null).order("created_at", { ascending: false }).order("id", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (unreadOnly) query = query.is("read_at", null);
  if (kind) query = query.eq("kind", kind);
  const { data, error, count } = await query;
  if (error) throw new Error("Notification centre is temporarily unavailable.");
  const base = new URLSearchParams();
  if (unreadOnly) base.set("filter", "unread");
  if (kind) base.set("kind", kind);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const linkFor = (nextPage: number) => { const p = new URLSearchParams(base); p.set("page", String(nextPage)); return `/notifications?${p}`; };
  return <div className="mx-auto max-w-4xl">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-sm font-semibold text-brand-primary-contrast">Your account</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-ink">Notifications</h1><p className="mt-2 text-sm text-slate-600">Updates about saved opportunities, verification and your account.</p></div>
      <form action={markAllNotificationsRead}><button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50"><CheckCheck aria-hidden="true" className="size-4" />Mark all as read</button></form>
    </div>
    {params.error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">We couldn’t update notifications. Please retry.</p>}
    {params.updated && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">Notification status updated.</p>}
    <div className="mt-7 flex flex-wrap gap-2" aria-label="Notification filters">
      <Link href="/notifications" aria-current={!unreadOnly && !kind ? "page" : undefined} className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 aria-[current=page]:border-brand-primary aria-[current=page]:bg-brand-pale">All</Link>
      <Link href="/notifications?filter=unread" aria-current={unreadOnly ? "page" : undefined} className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 aria-[current=page]:border-brand-primary aria-[current=page]:bg-brand-pale">Unread</Link>
      <form method="get" className="flex gap-2">
        {unreadOnly && <input type="hidden" name="filter" value="unread" />}
        <label className="sr-only" htmlFor="notification-category">Filter category</label>
        <select id="notification-category" name="kind" defaultValue={kind ?? ""} className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700">
          <option value="">All categories</option>{kinds.map((item) => <option value={item} key={item}>{labels[item]}</option>)}
        </select>
        <button className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700">Filter</button>
      </form>
    </div>
    <ul className="mt-5 space-y-3">
      {data.length ? data.map((item) => <li key={item.id} className={item.read_at ? "rounded-2xl border border-slate-200 bg-white p-5" : "rounded-2xl border border-brand-aqua bg-white p-5 shadow-sm"}>
        <div className="flex gap-3"><span aria-hidden="true" className={item.read_at ? "mt-1.5 size-2.5 shrink-0 rounded-full bg-slate-300" : "mt-1.5 size-2.5 shrink-0 rounded-full bg-brand-primary"} />
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{labels[item.kind as (typeof kinds)[number]] ?? "Account update"}</span><time className="text-xs text-slate-500">{timeLabel(item.created_at)}</time></div>
            <h2 className="mt-2 font-semibold text-brand-ink">{item.title}</h2><p className="mt-1 text-sm leading-6 text-slate-600">{item.body}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">{item.target_path && <Link className="text-sm font-semibold text-brand-primary-contrast underline-offset-4 hover:underline" href={item.target_path}>View details</Link>}
              {!item.read_at && <form action={markNotificationRead}><input type="hidden" name="notificationId" value={item.id} /><button className="min-h-9 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Mark as read</button></form>}
              <form action={archiveNotification}><input type="hidden" name="notificationId" value={item.id} /><button className="min-h-9 rounded-lg px-2 text-sm font-medium text-slate-500 hover:bg-slate-50">Archive</button></form>
            </div>
          </div>
        </div>
      </li>) : <li className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><Bell aria-hidden="true" className="mx-auto size-8 text-slate-400" /><h2 className="mt-3 font-semibold text-brand-ink">No notifications here</h2><p className="mt-1 text-sm text-slate-600">{unreadOnly ? "You have no unread notifications." : "When there’s an account or opportunity update, it will appear here."}</p></li>}
    </ul>
    {totalPages > 1 && <nav aria-label="Notification pages" className="mt-6 flex items-center justify-between"><span className="text-sm text-slate-600">Page {page} of {totalPages}</span><div className="flex gap-2">{page > 1 && <Link className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" href={linkFor(page-1)}><ChevronLeft aria-hidden="true" className="size-4" />Previous</Link>}{page < totalPages && <Link className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" href={linkFor(page+1)}>Next<ChevronRight aria-hidden="true" className="size-4" /></Link>}</div></nav>}
  </div>;
}
