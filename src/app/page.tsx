import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  CodeXml,
  Compass,
  GraduationCap,
  Handshake,
  Landmark,
  Megaphone,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink } from "@/components/ui/button-link";
import type { Metadata } from "next";
import { getPublicIndexingOrigin } from "@/lib/seo/public-indexing.mjs";

export function generateMetadata(): Metadata {
  const origin = getPublicIndexingOrigin();
  return {
    title: "Discover student opportunities beyond your campus",
    description: "Explore hackathons, internships, scholarships, workshops and competitions with Zevunio.",
    ...(origin ? { alternates: { canonical: origin } } : {}),
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: "Zevunio",
      title: "Discover student opportunities beyond your campus",
      description: "Explore hackathons, internships, scholarships, workshops and competitions with Zevunio.",
    },
    twitter: {
      card: "summary",
      title: "Discover student opportunities beyond your campus",
      description: "Explore hackathons, internships, scholarships, workshops and competitions with Zevunio.",
    },
  };
}

const opportunityTypes = [
  { label: "Hackathons", detail: "Build with a team", Icon: CodeXml, tint: "bg-brand-pale text-brand-forest" },
  { label: "Campus fests", detail: "Find your next stage", Icon: Sparkles, tint: "bg-amber-100 text-amber-700" },
  { label: "Internships", detail: "Start with real work", Icon: BriefcaseBusiness, tint: "bg-sky-100 text-sky-700" },
  { label: "Scholarships", detail: "Back your ambition", Icon: Award, tint: "bg-emerald-100 text-emerald-700" },
  { label: "Workshops", detail: "Learn by doing", Icon: BookOpenCheck, tint: "bg-rose-100 text-rose-700" },
  { label: "Competitions", detail: "Put ideas to the test", Icon: Landmark, tint: "bg-indigo-100 text-indigo-700" },
];

const howItWorks = [
  {
    number: "01",
    title: "Create your student profile",
    body: "Choose your college, programme and interests. Your details shape what you can discover.",
    Icon: GraduationCap,
  },
  {
    number: "02",
    title: "Verify your college affiliation",
    body: "Send a college ID for a manual review. Your verification document stays in private storage.",
    Icon: ShieldCheck,
  },
  {
    number: "03",
    title: "Find the opportunities that fit",
    body: "Explore events and programmes with eligibility and deadlines made easier to understand.",
    Icon: Compass,
  },
];

export default function Home() {
  const origin = getPublicIndexingOrigin();
  const websiteJsonLd = origin ? JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Zevunio",
    url: origin,
    description: "Explore student opportunities beyond your campus.",
  }).replace(/</g, "\\u003c") : null;
  return (
    <main className="overflow-hidden bg-brand-background">
      {websiteJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: websiteJsonLd }} />}
      <SiteHeader />

      <section className="relative isolate border-b border-brand-pale bg-[linear-gradient(135deg,#DDF4ED_0%,#F5FAF8_48%,#E9F7F3_100%)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -right-48 -top-52 size-[34rem] rounded-full border border-brand-aqua/70" />
          <div className="absolute -right-20 -top-24 size-[24rem] rounded-full border border-brand-aqua/60" />
          <div className="absolute bottom-0 left-1/3 h-px w-1/2 bg-gradient-to-r from-transparent via-brand-aqua to-transparent" />
        </div>
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-16 sm:px-8 sm:pb-24 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:px-12 lg:pb-28 lg:pt-24">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-aqua bg-white/75 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-brand-forest">
              <span className="size-1.5 rounded-full bg-brand-success" />
              A clearer way to find what’s next
            </p>
            <h1 className="mt-7 text-[clamp(3rem,7.2vw,5.4rem)] font-semibold leading-[0.99] tracking-[-0.075em] text-brand-ink">
              Your campus is just the <span className="text-brand-primary-contrast">beginning.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600 sm:text-xl sm:leading-9">
              Hackathons, internships, scholarships and more, gathered around the things you want to learn and do.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/signup/student" size="large">
                Join as a student <ArrowRight aria-hidden="true" className="size-4" />
              </ButtonLink>
              <ButtonLink href="/signup/organiser" size="large" variant="secondary">
                I organise opportunities <ArrowUpRight aria-hidden="true" className="size-4" />
              </ButtonLink>
            </div>
            <p className="mt-5 text-sm text-slate-600">
              College verification is required before students can access the opportunity feed.
            </p>
          </div>

          <div aria-label="Illustrative opportunity preview" className="relative mx-auto w-full max-w-[520px]">
            <div aria-hidden="true" className="absolute -left-9 top-12 hidden size-20 rounded-[28px] border border-brand-aqua bg-white/60 shadow-sm md:block" />
            <div aria-hidden="true" className="absolute -right-4 bottom-16 hidden size-14 rotate-12 rounded-2xl bg-amber-200/80 md:block" />
            <div className="relative rounded-[30px] border border-white bg-white p-4 shadow-[0_28px_90px_rgb(5_38_31_/_0.14)] sm:p-6">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-brand-ink">
                    <span className="grid size-8 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast">
                      <Compass aria-hidden="true" className="size-4" />
                    </span>
                    Your opportunity radar
                  </div>
                  <p className="ml-10 mt-1 text-xs text-slate-600">A sample of what you can discover</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">Illustration</span>
              </div>

              <div className="mt-4 rounded-2xl border border-brand-pale bg-brand-pale/70 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-forest">HACKATHON</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"><CalendarDays aria-hidden="true" className="size-3.5" /> 12 days left</span>
                </div>
                <h2 className="mt-4 text-lg font-semibold tracking-tight text-brand-ink sm:text-xl">Build for a better tomorrow</h2>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">A fictional campus challenge for curious makers.</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5">Hybrid</span>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5">Teams of 2–4</span>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5">Eligibility matched</span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="grid size-9 place-items-center rounded-xl bg-sky-50 text-sky-700"><BriefcaseBusiness aria-hidden="true" className="size-4" /></div>
                  <p className="mt-3 text-sm font-semibold text-brand-ink">Summer design internship</p>
                  <p className="mt-1 text-xs text-slate-600">Illustrative listing</p>
                </div>
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="grid size-9 place-items-center rounded-xl bg-amber-50 text-amber-700"><Award aria-hidden="true" className="size-4" /></div>
                  <p className="mt-3 text-sm font-semibold text-brand-ink">Future makers grant</p>
                  <p className="mt-1 text-xs text-slate-600">Illustrative listing</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
                <span>Personalised around your profile</span>
                <ArrowDownRight aria-hidden="true" className="size-4 text-brand-primary-contrast" />
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-slate-600">Illustrative interface preview. No public listings are shown here.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-12" id="opportunity-types">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">A wider field to explore</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Good opportunities don’t all look the same.</h2>
          </div>
          <p className="max-w-md text-base leading-7 text-slate-600">Find the formats that fit your interests, from building alongside a team to learning from people already doing the work.</p>
        </div>
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {opportunityTypes.map(({ label, detail, Icon, tint }) => (
            <article className="group rounded-2xl border border-slate-200 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-aqua hover:shadow-[0_14px_35px_rgb(5_38_31_/_0.08)]" key={label}>
              <div className={`grid size-11 place-items-center rounded-[14px] ${tint}`}><Icon aria-hidden="true" className="size-5" /></div>
              <div className="mt-5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-brand-ink">{label}</h3>
                  <p className="mt-1 text-sm text-slate-500">{detail}</p>
                </div>
                <ArrowUpRight aria-hidden="true" className="size-4 text-slate-400 transition group-hover:text-brand-primary-contrast" />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white" id="how-it-works">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">A thoughtful place to start</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Built around your next step.</h2>
            <p className="mt-4 text-base leading-7 text-slate-600">Zevunio helps bring the details into one place, so you can spend more energy deciding what’s right for you.</p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {howItWorks.map(({ number, title, body, Icon }) => (
              <article className="relative rounded-2xl border border-slate-200 bg-brand-background p-6 sm:p-7" key={number}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold tabular-nums text-brand-rich">{number}</span>
                  <span className="grid size-10 place-items-center rounded-xl bg-white text-brand-primary-contrast shadow-sm"><Icon aria-hidden="true" className="size-5" /></span>
                </div>
                <h3 className="mt-7 text-lg font-semibold tracking-tight text-brand-ink">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-12" id="trust">
        <div className="overflow-hidden rounded-[30px] bg-brand-ink px-6 py-10 text-white sm:px-10 sm:py-12 lg:px-14 lg:py-14">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-brand-aqua"><ShieldCheck aria-hidden="true" className="size-3.5" /> Designed around trust</p>
              <h2 className="mt-5 text-3xl font-semibold tracking-[-0.05em] sm:text-4xl">A student space should start with care.</h2>
              <p className="mt-4 max-w-xl leading-7 text-slate-300">College affiliation is reviewed before students can access the opportunity feed. Verification documents are held in private storage with restricted access.</p>
              <Link className="mt-6 inline-flex items-center gap-2 rounded-lg font-semibold text-white hover:text-brand-aqua" href="/signup/student">
                Start your profile <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5">
                <ShieldCheck aria-hidden="true" className="size-5 text-brand-mint" />
                <h3 className="mt-4 font-semibold">Private by design</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">Verification documents are not public profile content.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5">
                <UsersRound aria-hidden="true" className="size-5 text-brand-aqua" />
                <h3 className="mt-4 font-semibold">Reviewed by people</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">Student affiliation starts with a manual review.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 sm:col-span-2">
                <div className="flex items-start gap-4">
                  <Handshake aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-300" />
                  <div>
                    <h3 className="font-semibold">Official registration stays with the organiser</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-300">When you find something that fits, registration continues through the organiser’s official link.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-brand-pale bg-[#eaf7f2]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-14 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">For student organisers and institutions</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-brand-ink sm:text-3xl">Help good opportunities travel further.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Create an organiser account to begin organisation verification. Publishing tools follow after approval.</p>
          </div>
          <ButtonLink href="/signup/organiser" size="large" variant="secondary">
            Continue as an organiser <Megaphone aria-hidden="true" className="size-4" />
          </ButtonLink>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
