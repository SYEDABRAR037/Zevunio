import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

const links = [
  { href: "#opportunity-types", label: "Opportunities" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#trust", label: "Student trust" },
];

export function SiteHeader() {
  return (
    <header className="relative z-20 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
        <BrandMark />
        <nav aria-label="Main navigation" className="hidden items-center gap-8 lg:flex">
          {links.map((link) => (
            <Link
              className="text-sm font-medium text-slate-600 transition-colors hover:text-brand-ink"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-3 sm:flex">
          <Link
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-brand-ink transition-colors hover:bg-slate-100"
            href="/login"
          >
            Log in
          </Link>
          <Link
            className="inline-flex items-center gap-2 rounded-xl bg-brand-primary-contrast px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-primary"
            href="/signup"
          >
            Get started <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <details className="group relative sm:hidden">
          <summary
            aria-label="Open navigation menu"
            className="grid size-11 list-none cursor-pointer place-items-center rounded-xl border border-slate-200 text-brand-ink [&::-webkit-details-marker]:hidden"
          >
            <Menu aria-hidden="true" className="size-5 group-open:hidden" />
            <X aria-hidden="true" className="hidden size-5 group-open:block" />
          </summary>
          <div className="absolute right-0 top-14 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
            <nav aria-label="Mobile navigation" className="grid gap-1">
              {links.map((link) => (
                <Link className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" href={link.href} key={link.href}>
                  {link.label}
                </Link>
              ))}
              <Link className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" href="/login">
                Log in
              </Link>
              <Link className="mt-1 rounded-lg bg-brand-primary-contrast px-3 py-2.5 text-sm font-semibold text-white" href="/signup">
                Create an account
              </Link>
            </nav>
          </div>
        </details>
      </div>
    </header>
  );
}
