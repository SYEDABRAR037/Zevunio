"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { status: string; version: string };
type Snapshot = { version?: string; error?: string };
const REFRESH_INTERVAL_MS = 30_000;

export function VerificationStatusRefresh({ status, version }: Props) {
  const router = useRouter();
  const busy = useRef(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [checkedMessage, setCheckedMessage] = useState("");

  const check = useCallback(async (manual: boolean) => {
    if (busy.current || (!manual && document.visibilityState !== "visible")) return;
    busy.current = true;
    if (manual) setChecking(true);
    setError("");
    setCheckedMessage("");
    try {
      const response = await fetch("/api/verification/status", { cache: "no-store", headers: { Accept: "application/json" } });
      const result = await response.json() as Snapshot;
      if (!response.ok || typeof result.version !== "string") throw new Error(result.error ?? "Status refresh failed.");
      if (result.version !== version) router.refresh();
      else if (manual) setCheckedMessage("Your verification status is up to date.");
    } catch {
      setError("We couldn’t refresh your status. Check your connection and try again.");
    } finally {
      busy.current = false;
      if (manual) setChecking(false);
    }
  }, [router, version]);

  useEffect(() => {
    if (status !== "pending_review") return;
    const timer = window.setInterval(() => void check(false), REFRESH_INTERVAL_MS);
    const resumeCheck = () => {
      if (document.visibilityState === "visible") void check(false);
    };
    document.addEventListener("visibilitychange", resumeCheck);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resumeCheck);
    };
  }, [check, status, version]);

  return (
    <div className="mt-5 grid justify-items-start gap-2">
      <Button onClick={() => void check(true)} disabled={checking} type="button" variant="secondary">
        <RefreshCw aria-hidden="true" className={`size-4 ${checking ? "animate-spin" : ""}`} />
        {checking ? "Checking…" : "Check verification status"}
      </Button>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      {checkedMessage && <p className="text-sm text-slate-600" role="status">{checkedMessage}</p>}
      <p className="text-xs text-slate-500">While this page is open, pending reviews refresh automatically every 30 seconds when this tab is active.</p>
    </div>
  );
}
