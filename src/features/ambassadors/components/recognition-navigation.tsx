import Link from "next/link";

const links = [
  ["/ambassadors/achievements", "Achievements"],
  ["/ambassadors/certificates", "Certificates"],
  ["/ambassadors/leaderboard", "Leaderboard"],
  ["/ambassadors/resources", "Resources"],
  ["/ambassadors/partnerships", "Partnerships"],
] as const;

export function RecognitionNavigation({ current }: { current: (typeof links)[number][0] }) {
  return <nav aria-label="Ambassador recognition" className="flex flex-wrap gap-2">
    {links.map(([href, label]) => <Link key={href} aria-current={href === current ? "page" : undefined} href={href} className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 ${href === current ? "border-brand-rich bg-brand-primary text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{label}</Link>)}
  </nav>;
}
