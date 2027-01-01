"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { toggleSavedOpportunity } from "./actions";

export function SaveOpportunityButton({ opportunityId, initialSaved = false }: { opportunityId: string; initialSaved?: boolean }) {
  const [saved, setSaved] = useState(initialSaved);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function toggle() {
    setMessage("");
    startTransition(async () => {
      const result = await toggleSavedOpportunity(opportunityId, !saved);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setSaved(result.saved);
      router.refresh();
    });
  }

  return (
    <div>
      <button type="button" disabled={pending} onClick={toggle} aria-pressed={saved}
        aria-label={saved ? "Remove from saved opportunities" : "Save opportunity"}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-brand-ink hover:border-brand-aqua hover:text-brand-primary-contrast focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60">
        <Bookmark aria-hidden="true" className={`size-4 ${saved ? "fill-current text-brand-primary-contrast" : ""}`} />
        <span className="hidden sm:inline">{pending ? "Saving…" : saved ? "Saved" : "Save"}</span>
      </button>
      {message && <p role="status" className="mt-1 text-xs text-rose-700">{message}</p>}
    </div>
  );
}
