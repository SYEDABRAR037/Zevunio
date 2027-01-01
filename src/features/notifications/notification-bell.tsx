import Link from "next/link";
import { Bell } from "lucide-react";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

const timeLabel = (value: string) => new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
}).format(new Date(value));

export async function NotificationBell() {
  const { supabase } = await requireAuthenticatedUser();
  const [countResult, previewResult] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null).is("archived_at", null),
    supabase.from("notifications").select("id,kind,title,body,created_at,read_at,target_path")
      .is("archived_at", null).order("created_at", { ascending: false }).limit(4),
  ]);
  const queryError = countResult.error ?? previewResult.error;
  if (queryError) {
    // An expired/unauthorized identity is an authorization failure and must
    // remain visible to the protected layout. For a temporary data-service
    // outage, preserve navigation without inventing an unread count or
    // turning an otherwise useful page into a server error.
    const httpStatus = (queryError as typeof queryError & { status?: number }).status;
    if (httpStatus === 401 || httpStatus === 403 || queryError.code === "42501" || queryError.code === "PGRST301" || queryError.code === "PGRST302") {
      throw new Error("Notification access is not authorized.");
    }
    return <Link href="/notifications" aria-label="Notifications temporarily unavailable" title="Notifications are temporarily unavailable. Try again from the notification centre."
      className="relative inline-flex min-h-10 items-center justify-center rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:px-3">
      <Bell aria-hidden="true" className="size-4" /><span className="sr-only">Notifications temporarily unavailable</span>
    </Link>;
  }
  const unread = countResult.count ?? 0;
  const preview = previewResult.data ?? [];
  return <details className="relative">
    <summary role="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative inline-flex min-h-10 cursor-pointer list-none items-center justify-center rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:px-3">
      <Bell aria-hidden="true" className="size-4" />
      <span className="sr-only">Notifications</span>
      {unread > 0 && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid min-h-5 min-w-5 place-items-center rounded-full bg-brand-primary-contrast px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
    </summary>
    <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="flex items-center justify-between px-2 py-1"><h2 className="font-semibold text-brand-ink">Notifications</h2><span className="text-xs text-slate-500">{unread} unread</span></div>
      {preview.length ? <ul className="mt-2 divide-y divide-slate-100">
        {preview.map((item) => <li key={item.id}>
          <Link href={item.target_path ?? "/notifications"} className="block rounded-xl px-2 py-3 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary">
            <span className="flex items-start gap-2"><span aria-hidden="true" className={item.read_at ? "mt-1.5 size-2 shrink-0 rounded-full bg-slate-200" : "mt-1.5 size-2 shrink-0 rounded-full bg-brand-primary"} />
              <span className="min-w-0"><span className="block text-sm font-semibold text-brand-ink">{item.title}</span><span className="mt-1 line-clamp-2 block text-xs leading-5 text-slate-600">{item.body}</span><time className="mt-1 block text-[11px] text-slate-500">{timeLabel(item.created_at)}</time></span></span>
          </Link>
        </li>)}
      </ul> : <p className="px-2 py-5 text-sm text-slate-600">You’re all caught up.</p>}
      <Link className="mt-2 block rounded-xl bg-slate-50 px-3 py-2.5 text-center text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale" href="/notifications">Open notification centre</Link>
    </div>
  </details>;
}
