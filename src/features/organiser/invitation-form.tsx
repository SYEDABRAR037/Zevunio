"use client";

import { useActionState, useState } from "react";
import { Copy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { createOrganisationInvitationAction, type OrganiserActionState } from "@/features/organiser/actions";

export function InvitationForm({ organisationId }: { organisationId: string }) {
  const [state, action, pending] = useActionState(createOrganisationInvitationAction, {} as OrganiserActionState);
  const [copied, setCopied] = useState(false);
  async function copyLink() {
    if (!state.invitationUrl) return;
    try {
      await navigator.clipboard.writeText(state.invitationUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return <form action={action} className="mt-5 space-y-4 rounded-2xl border border-slate-200 p-4">
    <input name="organisation_id" type="hidden" value={organisationId} />
    <h3 className="font-semibold text-brand-ink"><UserPlus aria-hidden="true" className="mr-2 inline size-4" />Invite a teammate</h3>
    <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
      <FormField htmlFor="invite_email" label="Confirmed account email"><Input autoComplete="email" id="invite_email" maxLength={254} name="email" required type="email" /></FormField>
      <FormField htmlFor="invite_permission" label="Permission"><select className="min-h-12 w-full rounded-xl border border-slate-300 px-3" id="invite_permission" name="permission" defaultValue="editor"><option value="admin">Admin</option><option value="publisher">Publisher</option><option value="editor">Editor</option><option value="viewer">Viewer</option></select></FormField>
    </div>
    <p className="text-xs leading-5 text-slate-500">The invite link is single-use, tied to this exact confirmed email and expires in seven days. In local development, invitations are delivered only to Mailpit.</p>
    {state.error && <p role="alert" className="text-sm text-rose-800">{state.error}</p>}
    {state.message && <p role="status" className="text-sm text-emerald-900">{state.message}</p>}
    {state.invitationUrl && <div className="rounded-xl bg-brand-pale p-3"><label className="block text-xs font-semibold text-brand-deep" htmlFor="invitation-url">One-time invitation link</label><input className="mt-2 w-full rounded-lg border border-brand-aqua bg-white px-3 py-2 text-xs" id="invitation-url" readOnly value={state.invitationUrl} /><Button className="mt-2 min-h-9 px-3" onClick={copyLink} type="button" variant="secondary"><Copy aria-hidden="true" className="size-4" />{copied ? "Copied" : "Copy link"}</Button></div>}
    <Button disabled={pending} type="submit">{pending ? "Creating…" : "Create invitation"}</Button>
  </form>;
}
