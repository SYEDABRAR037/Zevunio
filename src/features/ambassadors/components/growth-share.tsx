"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

export function GrowthShare({ url }: { url: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Tracking link copied.");
    } catch {
      setStatus("Copy was unavailable. Select and copy the link text below.");
    }
  }
  async function share() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: "Discover beyond your campus", text: "Explore student opportunities with Zevunio.", url });
      setStatus("Share sheet opened.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus("Sharing was unavailable. You can copy the link instead.");
    }
  }
  return <div className="mt-3 flex flex-wrap items-center gap-2">
    <button type="button" onClick={copy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-brand-ink">
      {status === "Tracking link copied." ? <Check aria-hidden="true" className="size-4"/> : <Copy aria-hidden="true" className="size-4"/>}Copy link
    </button>
    <button type="button" onClick={share} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-brand-ink">
      <Share2 aria-hidden="true" className="size-4"/>Share
    </button>
    <p role="status" aria-live="polite" className="sr-only">{status}</p>
  </div>;
}
