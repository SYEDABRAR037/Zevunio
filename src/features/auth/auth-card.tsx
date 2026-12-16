import type { ReactNode } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { Card } from "@/components/ui/card";

type AuthCardProps = {
  children: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  backHref?: string;
  footer?: ReactNode;
};

export function AuthCard({ children, description, eyebrow, title, backHref = "/", footer }: AuthCardProps) {
  return (
    <main className="min-h-screen bg-brand-background px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <BrandMark />
        <Link className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-white hover:text-brand-ink" href={backHref}>
          <ArrowLeft aria-hidden="true" className="size-4" /> <span className="hidden sm:inline">Back</span>
        </Link>
      </div>
      <div className="mx-auto grid max-w-6xl gap-8 py-10 lg:grid-cols-[0.78fr_1.22fr] lg:items-stretch lg:py-16">
        <aside className="relative hidden overflow-hidden rounded-[30px] bg-brand-ink p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div aria-hidden="true" className="absolute -right-24 -top-24 size-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-10 top-0 size-52 rounded-full border border-white/10" />
          <div className="relative">
            <BrandMark href="/" light />
            <div className="mt-16 max-w-md">
              <span className="grid size-12 place-items-center rounded-2xl bg-white/10 text-violet-200"><ShieldCheck aria-hidden="true" className="size-6" /></span>
              <p className="mt-8 text-xs font-bold uppercase tracking-[0.16em] text-violet-200">Discover beyond your campus</p>
              <p className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.05em]">Make room for what’s next.</p>
              <p className="mt-4 leading-7 text-slate-300">Start with a profile that reflects what you study and what you’re curious about.</p>
            </div>
          </div>
          <p className="relative text-xs text-slate-400">Student access begins after college affiliation review.</p>
        </aside>
        <Card as="section" className="mx-auto w-full max-w-xl rounded-[28px] p-6 shadow-[0_16px_60px_rgb(17_19_34_/_0.06)] sm:p-9 lg:mx-0 lg:max-w-none lg:p-11">
          <div className="mb-8 lg:hidden"><BrandMark /></div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{eyebrow}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600 sm:text-base">{description}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-7 border-t border-slate-100 pt-6">{footer}</div>}
        </Card>
      </div>
    </main>
  );
}
