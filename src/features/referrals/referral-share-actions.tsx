"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReferralShareActions({ code, link }: { code: string; link: string }) {
  const [status, setStatus] = useState("");

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(`${label} copied.`);
    } catch {
      setStatus("Copy is unavailable in this browser. Select the referral link to copy it.");
    }
  }

  async function share() {
    if (!navigator.share) {
      await copy(link, "Referral link");
      return;
    }
    try {
      await navigator.share({ title: "Discover beyond your campus with Zevunio", text: "Join me on Zevunio to discover student opportunities.", url: link });
      setStatus("Share sheet opened.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus("Sharing is unavailable. You can copy the referral link instead.");
    }
  }

  return <div className="mt-5 grid gap-3 sm:grid-cols-2">
    <Button className="w-full" onClick={() => void copy(code, "Referral code")} type="button" variant="secondary"><Copy aria-hidden="true" className="size-4" />Copy code</Button>
    <Button className="w-full" onClick={() => void copy(link, "Referral link")} type="button" variant="secondary"><Copy aria-hidden="true" className="size-4" />Copy referral link</Button>
    <Button className="w-full" onClick={() => void share()} type="button"><Share2 aria-hidden="true" className="size-4" />Share referral link</Button>
    <p aria-live="polite" className="min-h-5 text-xs text-slate-600 sm:col-span-2">{status && <><Check aria-hidden="true" className="mr-1 inline size-3.5 text-emerald-700" />{status}</>}</p>
  </div>;
}
