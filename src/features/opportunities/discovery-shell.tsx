import Link from "next/link";
import { Bookmark, Compass, FilePlus2, ListChecks, Search, UserRound } from "lucide-react";
import type { ReactNode } from "react";

const links = [
  { href: "/dashboard", label: "Discover", icon: Compass },
  { href: "/explore", label: "Explore", icon: Search },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/opportunities/submit", label: "Submit opportunity", icon: FilePlus2 },
  { href: "/submissions", label: "My submissions", icon: ListChecks },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function DiscoveryShell({ active, children }: { active: string; children: ReactNode }) {
  return (
    <div className="grid gap-8 pb-20 lg:grid-cols-[210px_minmax(0,1fr)] lg:pb-0">
      <aside className="hidden lg:block">
        <nav aria-label="Student discovery" className="sticky top-6 space-y-1 rounded-2xl border border-slate-200 bg-white p-2">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} aria-current={active === href ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${active === href ? "bg-brand-pale text-brand-primary-contrast" : "text-slate-600 hover:bg-slate-50 hover:text-brand-ink"}`}
              href={href}>
              <Icon aria-hidden="true" className="size-4" />{label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
      <nav aria-label="Student discovery" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1 backdrop-blur lg:hidden">
        <ul className="mx-auto flex max-w-xl justify-around">
          {links.slice(0, 5).map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link aria-current={active === href ? "page" : undefined} className={`flex min-h-12 min-w-14 flex-col items-center justify-center gap-1 rounded-lg px-2 text-[10px] font-semibold ${active === href ? "text-brand-primary-contrast" : "text-slate-500"}`} href={href}>
                <Icon aria-hidden="true" className="size-4" /><span>{label === "Submit opportunity" ? "Submit" : label === "My submissions" ? "Activity" : label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
