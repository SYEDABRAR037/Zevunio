"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Factor = { id: string; status: string; friendly_name?: string | null };

export function AdminMfaSetup() {
  const router = useRouter();
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [manualSecret, setManualSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Checking administrator authenticator status.");

  useEffect(() => {
    let active = true;
    void createSupabaseBrowserClient().auth.mfa.listFactors().then(({ data, error }) => {
      if (!active) return;
      if (error) { setMessage("Authenticator status is unavailable. Reload to retry."); return; }
      const verified = (data?.totp ?? []).find((factor: Factor) => factor.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        setMessage("Enter a current code from your authenticator app to continue to administrator tools.");
      } else {
        setMessage("Set up a time-based authenticator to protect administrator access.");
      }
    }).catch(() => { if (active) setMessage("Authenticator status is unavailable. Reload to retry."); });
    return () => { active = false; };
  }, []);

  async function enroll() {
    setBusy(true); setMessage("Starting authenticator setup.");
    try {
      const { data, error } = await createSupabaseBrowserClient().auth.mfa.enroll({ factorType: "totp", friendlyName: "Zevunio administrator" });
      if (error || !data?.totp || !data.id) throw error ?? new Error("Enrollment unavailable");
      setFactorId(data.id);
      setQrCode(data.totp.qr_code.startsWith("data:image/svg+xml") ? data.totp.qr_code : "");
      setManualSecret(data.totp.secret);
      setMessage("Scan the code in an authenticator app, then enter a current six-digit code to verify setup.");
    } catch {
      setMessage("Authenticator setup could not start. No administrator action was taken.");
    } finally { setBusy(false); }
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factorId || !/^\d{6,8}$/.test(code)) { setMessage("Enter a valid authenticator code."); return; }
    setBusy(true); setMessage("Verifying the authenticator code.");
    try {
      const { error } = await createSupabaseBrowserClient().auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      setMessage("Administrator MFA verified. Opening the protected workspace.");
      router.replace("/admin");
      router.refresh();
    } catch {
      setMessage("The code was not accepted. Check the authenticator clock and try again.");
      setCode("");
    } finally { setBusy(false); }
  }

  return <section className="mt-6 max-w-xl rounded-2xl border border-brand-pale bg-white p-5 shadow-sm">
    <p role="status" aria-live="polite" className="text-sm leading-6 text-slate-700">{message}</p>
    {!factorId && <button type="button" disabled={busy} onClick={enroll} className="mt-4 min-h-11 rounded-xl bg-brand-ink px-4 text-sm font-semibold text-white disabled:opacity-60">Set up authenticator</button>}
    {qrCode && <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4"><Image src={qrCode} alt="QR code for the Zevunio administrator authenticator" width={192} height={192} unoptimized className="mx-auto size-48" /><p className="mt-3 text-xs text-slate-600">If you cannot scan the code, enter this setup key in your authenticator app.</p><code className="mt-2 block break-all rounded-lg bg-slate-50 p-3 text-xs text-slate-800">{manualSecret}</code></div>}
    {factorId && <form onSubmit={verify} className="mt-4 space-y-3"><label htmlFor="admin-mfa-code" className="block text-sm font-semibold text-brand-ink">Authenticator code<input id="admin-mfa-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" required className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono text-base" /></label><button disabled={busy} className="min-h-11 rounded-xl bg-brand-ink px-4 text-sm font-semibold text-white disabled:opacity-60">Verify and continue</button></form>}
  </section>;
}
