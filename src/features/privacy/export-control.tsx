"use client";

import { useState } from "react";

type PreparedExport = { status: string; requestId: string; expiresAt: string; downloadCapability: string | null; duplicate: boolean };

export function PersonalDataExportControl() {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  async function prepareAndDownload() {
    if (pending) return;
    setPending(true);
    setStatus("Preparing your encrypted export.");
    try {
      const preparedResponse = await fetch("/api/privacy/export", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
        cache: "no-store",
      });
      if (!preparedResponse.ok) {
        const failure = await preparedResponse.json().catch(() => null) as { error?: string } | null;
        throw new Error(failure?.error ?? "The export could not be prepared.");
      }
      const prepared = await preparedResponse.json() as PreparedExport;
      if (typeof prepared.requestId !== "string" || typeof prepared.downloadCapability !== "string") {
        throw new Error("The export is ready, but this one-time download was not issued. Submit a new request.");
      }
      const downloadResponse = await fetch(`/api/privacy/export/${encodeURIComponent(prepared.requestId)}/download`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capability: prepared.downloadCapability }),
        cache: "no-store",
      });
      if (!downloadResponse.ok) throw new Error("The one-time download expired or could not be completed.");
      const objectUrl = URL.createObjectURL(await downloadResponse.blob());
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = "zevunio-personal-data-export-v1.json";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setStatus("Your one-time export was downloaded. The encrypted temporary artifact will be removed automatically by the cleanup worker.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The export could not be completed.");
    } finally {
      setPending(false);
    }
  }

  return <div className="mt-4 rounded-xl border border-brand-aqua bg-brand-pale p-4">
    <h3 className="font-semibold text-brand-ink">Download a personal data export</h3>
    <p className="mt-1 text-sm leading-5 text-slate-600">A recent sign-in is required. The export is encrypted while stored and its download capability can be used once.</p>
    <button type="button" onClick={prepareAndDownload} disabled={pending}
      className="mt-3 min-h-10 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">
      {pending ? "Preparing export…" : "Prepare and download export"}
    </button>
    {status && <p className="mt-3 text-sm text-brand-deep" role="status" aria-live="polite">{status}</p>}
  </div>;
}
