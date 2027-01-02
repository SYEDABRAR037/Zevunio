import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Globe2, Link2, Pencil, ShieldCheck, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadStudentProfile } from "@/features/profile/server/data";
import { requireStudentUser } from "@/features/auth/server/access";

export const metadata = { title: "Your profile" };
export const dynamic = "force-dynamic";

type CompletionResult = { complete?: boolean; percentage?: number };

export default async function StudentProfilePage() {
  const { supabase, userId } = await requireStudentUser("/profile");
  const [{ data: verification }, { data: completionData }, { data: currentApproval }] = await Promise.all([
    supabase.from("student_verifications").select("status,expires_at").eq("user_id", userId).maybeSingle(),
    supabase.rpc("student_profile_completion"),
    supabase.rpc("student_current_verification"),
  ]);
  const profile = await loadStudentProfile(supabase, userId);
  const completion = (completionData ?? {}) as CompletionResult;
  const currentlyVerified = Boolean(currentApproval);
  const initials = profile.displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "Z";
  const socials = [
    { href: profile.social.linkedin, label: "LinkedIn", icon: Link2 },
    { href: profile.social.instagram, label: "Instagram", icon: Link2 },
    { href: profile.social.github, label: "GitHub", icon: Link2 },
    { href: profile.social.portfolio, label: "Portfolio", icon: Globe2 },
  ].filter(({ href }) => Boolean(href));

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Your private profile</p><h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Profile</h1><p className="mt-3 text-sm leading-6 text-slate-600">Only you and authorised Zevunio administrators can view these details during this phase.</p></div>
        <Link className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary-contrast px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary" href={currentlyVerified && !completion.complete ? "/profile/complete" : "/profile/complete?edit=1"}><Pencil aria-hidden="true" className="size-4" />{completion.complete ? "Edit profile" : "Complete profile"}</Link>
      </div>

      {!completion.complete && <Card className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border-brand-pale bg-brand-pale p-5 sm:flex-row sm:items-center">
        <div><p className="font-semibold text-brand-ink">Profile completion · {completion.percentage ?? 0}%</p><p className="mt-1 text-sm leading-6 text-slate-600">{currentlyVerified ? "Finish the required profile information to open your dashboard." : "Your profile details stay private while student verification is in progress."}</p></div>
        <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:text-brand-forest" href={currentlyVerified ? "/profile/complete" : "/verification/status"}>{currentlyVerified ? "Continue profile setup" : "Check verification status"}<ArrowRight aria-hidden="true" className="size-4" /></Link>
      </Card>}

      <Card className="mt-6 overflow-hidden rounded-[28px]">
        <div className="bg-[linear-gradient(120deg,#f3f0ff_0%,#ffffff_56%)] p-6 sm:p-9">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            {profile.hasPhoto ? <Image src="/api/profile-photo" alt="Your profile photograph" width={112} height={112} loading="eager" unoptimized className="size-28 rounded-full border-4 border-white object-cover shadow-sm" /> : <div aria-label={`${initials} profile initials`} className="grid size-28 place-items-center rounded-full border-4 border-white bg-brand-pale text-2xl font-semibold text-brand-primary-contrast shadow-sm">{initials}</div>}
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-semibold tracking-tight text-brand-ink">{profile.displayName || "Student profile"}</h2>{currentlyVerified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"><ShieldCheck aria-hidden="true" className="size-3.5" />Verified student</span>}</div>
              <p className="mt-2 text-sm text-slate-600">{[profile.academic.institution, profile.academic.course, profile.academic.branch].filter(Boolean).join(" · ") || "Academic details await review"}</p>
              <p className="mt-1 text-sm text-slate-500">{[profile.academic.academicYear, profile.academic.graduationYear ? `Expected completion ${profile.academic.graduationYear}` : ""].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
        </div>
        <div className="grid gap-6 p-6 sm:p-9">
          <section aria-labelledby="about-heading"><div className="flex items-center gap-2"><Sparkles aria-hidden="true" className="size-4 text-brand-primary-contrast" /><h3 className="font-semibold text-brand-ink" id="about-heading">About me</h3></div><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">{profile.bio || "Add a short introduction about your interests and ambitions."}</p></section>
          <section aria-labelledby="skills-heading"><h3 className="font-semibold text-brand-ink" id="skills-heading">Skills</h3>{profile.skills.length ? <ul className="mt-3 flex flex-wrap gap-2">{profile.skills.map((skill) => <li className="rounded-full bg-brand-pale px-3 py-1.5 text-sm text-brand-deep" key={`${skill.id ?? "custom"}-${skill.name}`}>{skill.name}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No skills added.</p>}</section>
          <section aria-labelledby="interests-heading"><h3 className="font-semibold text-brand-ink" id="interests-heading">Interests</h3>{profile.interests.filter(({ selected }) => selected).length || profile.customInterests.length || profile.exploreEverything ? <ul className="mt-3 flex flex-wrap gap-2">{profile.interests.filter(({ selected }) => selected).map((interest) => <li className="rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700" key={interest.id}>{interest.name}</li>)}{profile.customInterests.map((interest) => <li className="rounded-full bg-emerald-50 px-3 py-1.5 text-sm text-emerald-900" key={`custom-${interest}`}>{interest}</li>)}{profile.exploreEverything && <li className="rounded-full bg-brand-pale px-3 py-1.5 text-sm text-brand-deep">Explore Everything</li>}</ul> : <p className="mt-2 text-sm text-slate-500">No interests added.</p>}</section>
          <section aria-labelledby="opportunity-preferences-heading"><h3 className="font-semibold text-brand-ink" id="opportunity-preferences-heading">Opportunity preferences</h3>{profile.opportunityTypes.filter(({ selected }) => selected).length ? <ul className="mt-3 flex flex-wrap gap-2">{profile.opportunityTypes.filter(({ selected }) => selected).map((type) => <li className="rounded-full bg-brand-pale px-3 py-1.5 text-sm text-brand-deep" key={type.id}>{type.name}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">All opportunity types are included by default.</p>}</section>
          <section aria-labelledby="social-heading"><h3 className="font-semibold text-brand-ink" id="social-heading">Links</h3>{socials.length ? <ul className="mt-3 flex flex-wrap gap-3">{socials.map(({ href, label, icon: Icon }) => <li key={label}><a className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" href={href} rel="noreferrer noopener nofollow" target="_blank"><Icon aria-hidden="true" className="size-4" />{label}</a></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No social links saved.</p>}</section>
          {profile.social.achievements.length > 0 && <section aria-labelledby="achievement-heading"><h3 className="font-semibold text-brand-ink" id="achievement-heading">Achievements</h3><ul className="mt-3 list-inside list-disc space-y-1 text-sm text-slate-600">{profile.social.achievements.map((achievement) => <li key={achievement}>{achievement}</li>)}</ul></section>}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5"><StatusBadge label={`Verification · ${verification?.status ?? "not submitted"}`} tone={currentlyVerified ? "success" : "warning"} /><span className="text-xs text-slate-500">{completion.complete ? "Mandatory profile complete" : "Profile details incomplete"}</span><Link className="ml-auto inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/verification/status">Verification status<ArrowRight aria-hidden="true" className="size-4" /></Link></div>
        </div>
      </Card>
    </div>
  );
}
