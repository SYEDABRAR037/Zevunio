import { Search, SlidersHorizontal } from "lucide-react";
import type { getDiscoveryTaxonomy } from "./queries";

type Taxonomy = Awaited<ReturnType<typeof getDiscoveryTaxonomy>>;

export function SearchFilters({ taxonomy, values = {} }: { taxonomy: Taxonomy; values?: Record<string, string | undefined> }) {
  return (
    <form action="/explore" method="get" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <label className="sr-only" htmlFor="opportunity-query">Search opportunities</label>
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="absolute left-3 top-3.5 size-4 text-slate-400" />
          <input id="opportunity-query" name="q" defaultValue={values.q} maxLength={120} placeholder="Search by title, topic, host or place"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-brand-ink placeholder:text-slate-400 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </div>
        <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary-contrast px-5 text-sm font-semibold text-white hover:bg-brand-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary" type="submit"><SlidersHorizontal aria-hidden="true" className="size-4" />Apply filters</button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-slate-600">Category
          <select name="category" defaultValue={values.category} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="">All categories</option>{taxonomy.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Opportunity type
          <select name="type" defaultValue={values.type} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="">All types</option>{taxonomy.types.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Participation
          <select name="format" defaultValue={values.format} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="">All formats</option><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">State
          <select name="state" defaultValue={values.state} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="">All India</option>{taxonomy.states.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">City
          <input name="city" defaultValue={values.city} maxLength={100} placeholder="Any city" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Participation
          <select name="mode" defaultValue={values.mode} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="">Individual or team</option><option value="individual">Individual</option><option value="team">Team</option><option value="either">Either</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Event from
          <input type="date" name="from" defaultValue={values.from} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Event through
          <input type="date" name="to" defaultValue={values.to} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Registration deadline from
          <input type="date" name="deadline_from" defaultValue={values.deadlineFrom} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Registration deadline through
          <input type="date" name="deadline_to" defaultValue={values.deadlineTo} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </label>
        <label className="text-xs font-semibold text-slate-600">Sort by
          <select name="sort" defaultValue={values.sort ?? "recommended"} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="recommended">Recommended</option><option value="recent">Recently published</option><option value="closing">Closing soon</option><option value="upcoming">Upcoming event</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Registration fee
          <select name="pricing" defaultValue={values.pricing ?? "all"} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="all">Free or paid</option><option value="free">Free only</option><option value="paid">Paid only</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Registration
          <select name="registration" defaultValue={values.registration ?? "all"} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
            <option value="all">Open and opening soon</option><option value="open">Open now</option><option value="opening_soon">Opening soon</option>
          </select>
        </label>
        <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-4">
          <a href="/explore" className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 underline-offset-4 hover:text-brand-primary-contrast hover:underline">Reset filters</a>
        </div>
      </div>
    </form>
  );
}
