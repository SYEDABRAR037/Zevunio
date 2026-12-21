import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton({ title }: { title: string }) {
  return (
    <div aria-busy="true" aria-label={title} className="mx-auto max-w-4xl space-y-6" role="status">
      <span className="sr-only">Loading {title.toLowerCase()}…</span>
      <Skeleton className="h-3 w-28" />
      <Skeleton className="h-10 w-3/4 max-w-xl" />
      <Skeleton className="h-5 w-full max-w-2xl" />
      <div className="space-y-5 rounded-[28px] border border-slate-200 bg-white p-6 sm:p-8">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full sm:w-2/3" />
      </div>
    </div>
  );
}
