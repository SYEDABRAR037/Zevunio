import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bell, BookOpen, GraduationCap, Search, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { DiscoveryShell } from "@/features/opportunities/discovery-shell";
import { OpportunityGrid } from "@/features/opportunities/opportunity-card";
import { getDiscoveryTaxonomy, getSavedOpportunityIds, searchOpportunities } from "@/features/opportunities/queries";

export const metadata = { title: "Opportunity Radar" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { email, supabase, userId } = await requireOpportunityStudent("/dashboard");
  const [profileResult, photoPathResult, taxonomy, recommended, closing, recent, upcoming, savedIds] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.rpc("authorized_student_photo_path", { p_user_id: userId }),
    getDiscoveryTaxonomy(supabase),
    searchOpportunities(supabase, { pageSize: 6, sort: "recommended" }),
    searchOpportunities(supabase, { pageSize: 3, sort: "closing" }),
    searchOpportunities(supabase, { pageSize: 3, sort: "recent" }),
    searchOpportunities(supabase, { pageSize: 3, sort: "upcoming" }),
    getSavedOpportunityIds(supabase, userId),
  ]);
  if (profileResult.error || photoPathResult.error) {
    throw new Error("Student dashboard profile details could not be loaded.");
  }
  const name = profileResult.data?.display_name?.trim() || "";
  const greeting = name.split(/\s+/)[0] || "";
  const avatarInitial = greeting.slice(0, 1).toUpperCase() || "S";
  const photoPath = photoPathResult.data;
  const photoUrl = typeof photoPath === "string" && photoPath.length > 0 ? "/api/profile-photo" : null;
  const failures = [recommended.error, closing.error, recent.error, upcoming.error].filter(Boolean);

  return (
    <DiscoveryShell active="/dashboard">
      <div className="space-y-10">
        <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2"><StatusBadge label="Student profile · Complete" tone="success" /><StatusBadge label="Affiliation verified" /></div>
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-brand-ink sm:text-4xl">{greeting ? `Your next opportunity starts here, ${greeting}.` : "Your next opportunity starts here."}</h1>
            <p className="mt-2 text-sm text-slate-600">Discover beyond your campus with opportunities selected for your interests and approved academic profile.</p>
            <p className="sr-only">Signed in as {email}</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            {photoUrl ? <Image src={photoUrl} width={48} height={48} unoptimized className="size-12 rounded-full object-cover" alt="Your profile photograph" />
              : <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-violet-100 font-semibold text-brand-primary-contrast">{avatarInitial}</span>}
            <div><p className="text-sm font-semibold text-brand-ink">{name || "Student"}</p><Link className="text-xs font-semibold text-brand-primary-contrast hover:underline" href="/profile">View profile</Link></div>
          </div>
        </section>

        <section aria-label="Search opportunities" className="rounded-3xl bg-brand-ink p-5 text-white sm:p-7">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-200">Opportunity Radar</p><h2 className="mt-1 text-xl font-semibold">Find something worth your time.</h2></div>
            <form action="/explore" method="get" className="flex w-full gap-2 md:max-w-xl">
              <label className="sr-only" htmlFor="dashboard-search">Search opportunities</label>
              <input id="dashboard-search" name="q" maxLength={120} placeholder="Try AI, internships, Pune…" className="min-h-12 min-w-0 flex-1 rounded-xl border border-white/20 bg-white px-4 text-sm text-brand-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-300" />
              <button className="grid min-h-12 min-w-12 place-items-center rounded-xl bg-brand-primary-contrast px-4 font-semibold hover:bg-violet-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" type="submit"><Search aria-hidden="true" className="size-4" /><span className="sr-only">Search</span></button>
            </form>
          </div>
        </section>

        <section aria-labelledby="categories-heading">
          <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Browse by category</p><h2 id="categories-heading" className="mt-1 text-xl font-semibold text-brand-ink">A good place to start</h2></div><Link className="text-sm font-semibold text-brand-primary-contrast hover:underline" href="/explore">All filters</Link></div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
            {taxonomy.categories.slice(0, 10).map((category) => <Link key={category.id} href={`/explore?category=${encodeURIComponent(category.id)}`} className="shrink-0 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-violet-300 hover:text-brand-primary-contrast">{category.name}</Link>)}
          </div>
        </section>

        {failures.length > 0 && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">We couldn’t refresh some opportunity lists. Try <Link className="font-semibold underline" href="/dashboard">loading the page again</Link>.</p>}

        <section aria-labelledby="radar-heading">
          <div className="mb-4 flex items-end justify-between gap-3"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-violet-100 text-brand-primary-contrast"><Sparkles aria-hidden="true" className="size-5" /></span><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary-contrast">Opportunity Radar</p><h2 id="radar-heading" className="text-xl font-semibold text-brand-ink">Picked for you</h2></div></div><Link href="/explore" className="text-sm font-semibold text-brand-primary-contrast hover:underline">Explore all <ArrowRight aria-hidden="true" className="ml-1 inline size-4" /></Link></div>
          <OpportunityGrid rows={recommended.rows} savedIds={savedIds} />
        </section>

        <section aria-labelledby="closing-heading">
          <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-700">Worth a quick look</p><h2 id="closing-heading" className="mt-1 text-xl font-semibold text-brand-ink">Registration closing soon</h2></div><Link href="/explore?sort=closing" className="text-sm font-semibold text-brand-primary-contrast hover:underline">See more</Link></div>
          <OpportunityGrid rows={closing.rows} savedIds={savedIds} />
        </section>

        <div className="grid gap-8 xl:grid-cols-2">
          <section aria-labelledby="recent-heading"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Freshly published</p><h2 id="recent-heading" className="mt-1 text-xl font-semibold text-brand-ink">Recently added</h2></div><Link href="/explore?sort=recent" className="text-sm font-semibold text-brand-primary-contrast hover:underline">See more</Link></div><OpportunityGrid rows={recent.rows} savedIds={savedIds} /></section>
          <section aria-labelledby="upcoming-heading"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Plan ahead</p><h2 id="upcoming-heading" className="mt-1 text-xl font-semibold text-brand-ink">Upcoming opportunities</h2></div><Link href="/explore?sort=upcoming" className="text-sm font-semibold text-brand-primary-contrast hover:underline">See more</Link></div><OpportunityGrid rows={upcoming.rows} savedIds={savedIds} /></section>
        </div>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card className="flex items-start gap-4 rounded-2xl p-5"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><BookOpen aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink">Share an opportunity</h2><p className="mt-1 text-sm leading-6 text-slate-600">Submit an event you found. It will be reviewed before it appears to other students.</p><Link className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-primary-contrast hover:underline" href="/opportunities/submit">Submit a listing <ArrowRight aria-hidden="true" className="size-4" /></Link></div></Card>
          <Card className="flex items-start gap-4 rounded-2xl p-5"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><Bell aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink">Account updates</h2><p className="mt-1 text-sm leading-6 text-slate-600">Check verification updates and important account notices.</p><Link className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-primary-contrast hover:underline" href="/verification/status">View updates <ArrowRight aria-hidden="true" className="size-4" /></Link></div></Card>
        </section>
        <p className="flex items-center gap-2 text-xs text-slate-500"><GraduationCap aria-hidden="true" className="size-4" />Eligibility is based on reviewer-approved academic information. Always review an organiser’s full requirements before registering.</p>
      </div>
    </DiscoveryShell>
  );
}
