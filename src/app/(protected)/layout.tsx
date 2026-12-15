import Link from "next/link";
import { Compass, Settings2 } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LogoutButton } from "@/features/auth/logout-button";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requireAuthenticatedUser();

  return (
    <div className="min-h-screen bg-brand-background">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
          <BrandMark />
          <nav aria-label="Account navigation" className="flex items-center gap-1 sm:gap-2">
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink" href="/dashboard">
              <Compass aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Overview</span>
            </Link>
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-ink" href="/settings">
              <Settings2 aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Settings</span>
            </Link>
            <span className="hidden h-6 w-px bg-slate-200 sm:block" />
            <LogoutButton compact />
          </nav>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100vh-72px)] max-w-7xl px-4 py-8 sm:px-8 sm:py-12 lg:px-12">
        {children}
      </main>
    </div>
  );
}
