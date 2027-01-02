export default function ExploreLoading() {
  return <div role="status" aria-label="Loading opportunities" aria-busy="true" className="space-y-5">
    <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200" />
    <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-80 animate-pulse rounded-2xl bg-slate-100" />)}</div>
  </div>;
}
