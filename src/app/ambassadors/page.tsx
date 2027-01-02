import Link from "next/link";
import { ArrowRight, Compass, ShieldCheck, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { getPublicAmbassadorProgrammes } from "@/features/ambassadors/server/data";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";

export const dynamic = "force-dynamic";
export const metadata = noIndexMetadata("Campus Ambassador Program");

export default async function CampusAmbassadorLandingPage() {
  const programmes = await getPublicAmbassadorProgrammes();
  return <main className="min-h-screen bg-brand-background text-brand-ink">
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 lg:py-16">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-brand-ink"><Compass aria-hidden="true" className="size-6 text-brand-primary-contrast" />Zevunio</Link>
      <section className="mt-14 grid gap-10 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary-contrast">Campus Ambassador Program</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-0.045em] sm:text-6xl">Help students discover beyond their campus.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600">Represent Zevunio in your college community, share useful student opportunities and help classmates find a trusted place to explore what is next.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/ambassadors/apply" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-ink px-5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">View application status <ArrowRight aria-hidden="true" className="size-4" /></Link>
            <Link href="/signup/student" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">Create a student account</Link>
          </div>
        </div>
        <Card className="border-slate-200 bg-white p-6 sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <div><ShieldCheck aria-hidden="true" className="size-6 text-brand-primary-contrast" /><h2 className="mt-3 text-base font-semibold">Verified students</h2><p className="mt-2 text-sm leading-6 text-slate-600">Applications use your existing, reviewer-approved student affiliation. No second student ID upload is requested.</p></div>
            <div><UsersRound aria-hidden="true" className="size-6 text-brand-primary-contrast" /><h2 className="mt-3 text-base font-semibold">Campus-specific places</h2><p className="mt-2 text-sm leading-6 text-slate-600">Programme capacity is configured for approved institutions and reviewed by an authorised Zevunio administrator.</p></div>
          </div>
        </Card>
      </section>
      <section className="mt-16" aria-labelledby="programmes-heading">
        <h2 id="programmes-heading" className="text-2xl font-semibold tracking-tight">Current programmes</h2>
        {programmes.length === 0 ? <Card className="mt-5 border-dashed p-7">
          <p className="font-semibold">Applications are not open right now.</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">The Campus Ambassador application intake is currently paused. Existing student applications can still be viewed after sign in.</p>
        </Card> : <div className="mt-5 grid gap-4 md:grid-cols-2">{programmes.map((programme) => <Card key={programme.programme_id} className="p-6">
          <h3 className="text-lg font-semibold">{programme.name}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{programme.description}</p>
          {programme.eligibility_description && <p className="mt-3 text-sm"><span className="font-semibold">Eligibility</span> · {programme.eligibility_description}</p>}
          <ul className="mt-4 space-y-2">{programme.cohorts.map((cohort) => <li key={cohort.cohort_id} className="rounded-xl bg-slate-50 p-3 text-sm"><span className="font-semibold">{cohort.name}</span><p className="mt-1 text-slate-600">Applications close {new Date(cohort.application_closes_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST</p></li>)}</ul>
          <Link href="/ambassadors/apply" className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white">Apply or check status <ArrowRight aria-hidden="true" className="size-4" /></Link>
        </Card>)}</div>}
      </section>
      <footer className="mt-16 border-t border-slate-200 pt-5 text-sm text-slate-500">Zevunio · Discover beyond your campus.</footer>
    </div>
  </main>;
}
