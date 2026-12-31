import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
        <div className="flex items-center gap-4">
          <BrandMark compact />
          <p className="text-sm text-slate-500">Discover beyond your campus.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-500">
          <Link className="hover:text-brand-ink" href="/login">Log in</Link>
          <Link className="hover:text-brand-ink" href="/signup/student">Join as a student</Link>
          <Link className="hover:text-brand-ink" href="/signup/organiser">For organisers</Link>
          <Link className="hover:text-brand-ink" href="/legal/privacy">Privacy draft</Link>
          <Link className="hover:text-brand-ink" href="/legal/terms">Terms draft</Link>
          <Link className="hover:text-brand-ink" href="/support">Support setup</Link>
          <Link className="hover:text-brand-ink" href="/account-deletion">Account deletion</Link>
          <span>© {new Date().getFullYear()} Zevunio</span>
        </div>
      </div>
    </footer>
  );
}
