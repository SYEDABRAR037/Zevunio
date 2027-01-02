"use client";

import { useActionState } from "react";
import { setCertificatePublicVerificationAction } from "@/features/ambassadors/recognition-actions";

const initialState = { error: null, link: null } as const;

export function CertificatePublication({ certificateId, membershipId, active }: { certificateId: string; membershipId: string; active: boolean }) {
  const [state, action, pending] = useActionState(setCertificatePublicVerificationAction, initialState);
  return <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <p className="text-sm font-semibold text-brand-ink">Optional public status verification</p>
    <p className="mt-1 text-xs leading-5 text-slate-600">Sharing is off unless you opt in. The public page shows certificate type and issue date. Your name is hidden unless separately selected. You can revoke the token at any time.</p>
    <form action={action} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
      <input type="hidden" name="certificate_id" value={certificateId}/><input type="hidden" name="membership_id" value={membershipId}/>
      <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="show_name" value="true" className="size-4 accent-brand-primary"/>Show my saved display name publicly</label>
      <button name="enabled" value={active ? "false" : "true"} disabled={pending} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-brand-ink disabled:opacity-60">{pending ? "Saving…" : active ? "Revoke public link" : "Create public verification link"}</button>
    </form>
    {state.error && <p role="alert" className="mt-3 text-sm text-rose-800">{state.error}</p>}
    {state.link && <div className="mt-3 rounded-lg border border-emerald-200 bg-white p-3"><p className="text-xs font-semibold text-emerald-900">Copy this one-time link now. Zevunio stores only its token hash. A new link replaces the previous one.</p><label className="mt-2 block text-xs font-semibold">Public status link<input readOnly value={state.link} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-700" onFocus={(event) => event.currentTarget.select()}/></label></div>}
    <p role="status" aria-live="polite" className="sr-only">{state.link ? "Public verification link created. Copy it now." : state.error ?? ""}</p>
  </div>;
}
