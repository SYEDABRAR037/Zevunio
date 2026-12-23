export default function NotificationsLoading() {
  return <div aria-busy="true" className="mx-auto max-w-4xl">
    <p className="text-sm font-semibold text-brand-primary-contrast">Your account</p>
    <div className="mt-2 h-9 w-56 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
    <div className="mt-7 h-10 w-full animate-pulse rounded-xl bg-slate-200 motion-reduce:animate-none" />
    <ul className="mt-5 space-y-3">{[1,2,3].map((item)=><li key={item} className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none" />)}</ul>
  </div>;
}
