"use client";

import Link from "next/link";

export default function NotificationsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-white p-7" role="alert">
    <p className="text-sm font-semibold text-amber-800">Notification service unavailable</p>
    <h1 className="mt-2 text-2xl font-bold text-brand-ink">We couldn’t load your notifications.</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Your notification records are unchanged. Try again or return to your dashboard.</p>
    <div className="mt-5 flex gap-3"><button onClick={reset} className="min-h-10 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-white">Try again</button><Link href="/dashboard" className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700">Dashboard</Link></div>
  </div>;
}
