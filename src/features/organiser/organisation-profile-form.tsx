"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { updateOrganisationProfileAction, type OrganiserActionState } from "@/features/organiser/actions";

const initialState: OrganiserActionState = {};

export function OrganisationProfileForm({
  organisation,
  officialEmail,
  representativeName,
  representativeRole,
  canEdit,
}: {
  organisation: { id: string; name: string; website_url: string | null; description: string; state: string | null; city: string | null };
  officialEmail: string | null;
  representativeName: string | null;
  representativeRole: string | null;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(updateOrganisationProfileAction, initialState);
  return (
    <Card className="mt-6 rounded-[28px] p-5 sm:p-8">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-brand-ink">Organisation profile</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Public listing details are separate from the confidential information submitted for verification.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <form action={action} className="space-y-5">
          <input name="organisation_id" type="hidden" value={organisation.id} />
          <FormField htmlFor="name" label="Organisation name"><Input defaultValue={organisation.name} disabled={!canEdit} id="name" maxLength={200} minLength={2} name="name" required /></FormField>
          <FormField htmlFor="website_url" label="Official website" hint="HTTPS only."><Input defaultValue={organisation.website_url ?? ""} disabled={!canEdit} id="website_url" name="website_url" placeholder="https://example.org" type="url" /></FormField>
          <FormField htmlFor="state" label="State or union territory"><Input defaultValue={organisation.state ?? ""} disabled={!canEdit} id="state" maxLength={100} name="state" /></FormField>
          <FormField htmlFor="city" label="City"><Input defaultValue={organisation.city ?? ""} disabled={!canEdit} id="city" maxLength={100} name="city" /></FormField>
          <FormField htmlFor="description" label="About this organisation"><textarea className="min-h-32 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-pale disabled:bg-slate-50" defaultValue={organisation.description} disabled={!canEdit} id="description" maxLength={2000} name="description" rows={5} /></FormField>
          {state.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{state.error}</p>}
          {state.message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{state.message}</p>}
          {canEdit && <Button disabled={pending} type="submit">{pending ? "Saving…" : "Save profile"}</Button>}
        </form>
        <aside className="rounded-2xl bg-slate-50 p-4">
          <h3 className="font-semibold text-brand-ink">Verification contact</h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Official email</dt><dd className="mt-1 break-all text-slate-800">{officialEmail || "Not provided"}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Representative</dt><dd className="mt-1 text-slate-800">{representativeName || "Not provided"}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Representative role</dt><dd className="mt-1 text-slate-800">{representativeRole || "Not provided"}</dd></div>
          </dl>
          <p className="mt-5 text-xs leading-5 text-slate-500">These verification details are visible only to authorised organisation owners, admins and reviewers.</p>
        </aside>
      </div>
      {!canEdit && <p className="mt-4 text-xs text-slate-500">Your current organisation permission is view-only for profile details.</p>}
    </Card>
  );
}
