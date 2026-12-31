import { LogOut } from "lucide-react";
import { signOutAction } from "@/features/auth/actions";

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  return (
    <form action={signOutAction}>
      <button className="inline-flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-brand-ink" type="submit">
        <LogOut aria-hidden="true" className="size-4" />
        {compact ? "Sign out" : "Log out"}
      </button>
    </form>
  );
}
