import Link from "next/link";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";
import { ArrowRight, GraduationCap, Megaphone, ShieldCheck } from "lucide-react";
import { AuthCard } from "@/features/auth/auth-card";

export const metadata = noIndexMetadata("Create an account");

const accountTypes = [
  {
    href: "/signup/student",
    title: "I’m a student",
    description: "Build a profile around your college, studies, and interests.",
    Icon: GraduationCap,
    background: "bg-brand-pale text-brand-forest",
  },
  {
    href: "/signup/organiser",
    title: "I’m an organiser",
    description: "Start organisation verification for your events and programmes.",
    Icon: Megaphone,
    background: "bg-amber-100 text-amber-800",
  },
];

export default function SignupPage() {
  return (
    <AuthCard
      description="Choose how you’ll use Zevunio. Account type helps direct your setup. Permissions still come from verified database records."
      eyebrow="Start with the right path"
      title="Create your account"
    >
      <div className="grid gap-3">
        {accountTypes.map(({ href, title, description, Icon, background }) => (
          <Link className="group flex min-h-24 items-center gap-4 rounded-2xl border border-slate-200 p-4 transition hover:border-brand-aqua hover:bg-brand-pale/50" href={href} key={href}>
            <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${background}`}><Icon aria-hidden="true" className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-brand-ink">{title}</span>
              <span className="mt-1 block text-sm leading-5 text-slate-500">{description}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-primary-contrast" />
          </Link>
        ))}
      </div>
      <p className="mt-6 flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-xs leading-5 text-slate-600">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary-contrast" />
        Student opportunity access is enabled only after college affiliation review.
      </p>
      <p className="mt-6 text-center text-sm text-slate-600">Already registered? <Link className="font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/login">Log in</Link></p>
    </AuthCard>
  );
}
