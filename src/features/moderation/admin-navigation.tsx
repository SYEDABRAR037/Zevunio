import Link from "next/link";
import { Activity, AlertTriangle, BellRing, Building2, ClipboardList, FileSearch, Gift, GraduationCap, Scale, ShieldAlert, ShieldCheck, UserRoundX, type LucideIcon } from "lucide-react";

type NavigationLink = readonly [href: string, label: string, icon: LucideIcon];

const reviewerLinks: readonly NavigationLink[] = [
  ["/admin", "Trust and safety", ShieldAlert],
  ["/admin/moderation", "Moderation queue", ClipboardList],
  ["/admin/reports", "Reports", AlertTriangle],
  ["/admin/cases", "Cases", FileSearch],
  ["/admin/organisations", "Organisations", Building2],
];

const administratorLinks: readonly NavigationLink[] = [
  ...reviewerLinks,
  ["/admin/appeals", "Appeals", Scale],
  ["/admin/verifications/reviewers", "Verification reviewers", ShieldCheck],
  ["/admin/audit", "Audit history", Activity],
  ["/admin/referrals", "Referrals and points", Gift],
  ["/admin/settings/notifications", "Review alerts", BellRing],
  ["/admin/privacy-requests", "Privacy requests", UserRoundX],
  ["/admin/ambassadors", "Campus ambassadors", GraduationCap],
];

export function AdminNavigation({ administrator = false }: { administrator?: boolean }) {
  const links = administrator ? administratorLinks : reviewerLinks;
  return (
    <nav aria-label="Trust and safety" className="mb-7 flex gap-2 overflow-x-auto border-b border-slate-200 pb-3">
      {links.map(([href, label, Icon]) => (
        <Link key={href} href={href} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:border-brand-aqua hover:bg-brand-pale focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
          <Icon aria-hidden="true" className="size-4 text-brand-primary-contrast" />{label}
        </Link>
      ))}
    </nav>
  );
}
