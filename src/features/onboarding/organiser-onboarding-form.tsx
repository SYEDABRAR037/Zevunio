"use client";

import { useActionState } from "react";
import { ArrowRight, Building2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { createOrganisationApplicationAction, type OnboardingActionState } from "@/features/onboarding/actions";
import type { Database } from "@/types/database.types";

type College = Pick<Database["public"]["Tables"]["colleges"]["Row"], "id" | "name" | "city">;

function Feedback({ state }: { state: OnboardingActionState }) {
  if (state.error) return <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{state.error}</p>;
  if (state.message) return <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{state.message}</p>;
  return null;
}

export function OrganiserOnboardingForm({ colleges, initialName }: { colleges: College[]; initialName: string }) {
  const [state, formAction, pending] = useActionState(createOrganisationApplicationAction, {});

  return (
    <form action={formAction} className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField htmlFor="organisation_name" label="Organisation name">
          <Input autoComplete="organization" id="organisation_name" maxLength={200} minLength={2} name="organisation_name" required />
        </FormField>
        <FormField htmlFor="organisation_type" label="Organisation type">
          <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" id="organisation_type" name="organisation_type" required defaultValue="">
            <option value="" disabled>Select a type</option>
            <option value="college">College or institution</option>
            <option value="student_club">Student club or society</option>
            <option value="nonprofit">Nonprofit or foundation</option>
            <option value="company">Company</option>
            <option value="other">Other</option>
          </select>
        </FormField>
        <FormField htmlFor="official_email" label="Official email" hint="Use an address the organisation can verify.">
          <Input autoComplete="email" id="official_email" maxLength={254} name="official_email" required type="email" />
        </FormField>
        <FormField htmlFor="website_url" label="Official website" hint="Optional. If provided, it must use HTTPS.">
          <Input autoComplete="url" id="website_url" name="website_url" placeholder="https://organisation.example" type="url" />
        </FormField>
        <FormField htmlFor="affiliated_college_id" label="College affiliation" hint="Select a college if this organisation is campus-affiliated.">
          <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" id="affiliated_college_id" name="affiliated_college_id" defaultValue="">
            <option value="">No college affiliation</option>
            {colleges.map((college) => <option key={college.id} value={college.id}>{college.name}{college.city ? ` · ${college.city}` : ""}</option>)}
          </select>
        </FormField>
        <FormField htmlFor="representative_name" label="Authorised representative">
          <Input autoComplete="name" defaultValue={initialName} id="representative_name" maxLength={100} minLength={2} name="representative_name" required />
        </FormField>
      </div>

      <Card className="rounded-2xl border-violet-100 bg-violet-50/60 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-primary"><ShieldCheck aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="font-semibold text-brand-ink">Review comes before publishing</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">This application creates an organisation workspace and names you as its owner. It does not verify the organisation or enable publishing. Evidence upload and reviewer decisions happen in the next secure workflow.</p>
          </div>
        </div>
      </Card>

      <Feedback state={state} />
      <Button disabled={pending} type="submit">{pending ? "Saving application…" : "Create organisation application"}<ArrowRight aria-hidden="true" className="size-4" /></Button>
      <p className="text-xs leading-5 text-slate-500"><Building2 aria-hidden="true" className="mr-1 inline size-3.5" />Organisation details are shown only to authorised members and reviewers until approval.</p>
    </form>
  );
}
