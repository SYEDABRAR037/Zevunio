"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Building2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SearchableDirectoryCombobox, type DirectoryOption } from "@/features/onboarding/searchable-directory-combobox";
import { createOrganisationApplicationAction, type OnboardingActionState } from "@/features/onboarding/actions";

function Feedback({ state }: { state: OnboardingActionState }) {
  if (state.error) return <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{state.error}</p>;
  if (state.message) return <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{state.message}</p>;
  return null;
}

export function OrganiserOnboardingForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState(createOrganisationApplicationAction, {});
  const [affiliatedCollege, setAffiliatedCollege] = useState<DirectoryOption | null>(null);

  return (
    <form action={formAction} className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField htmlFor="organisation_name" label="Organisation name">
          <Input autoComplete="organization" defaultValue={initialName} id="organisation_name" maxLength={200} minLength={2} name="organisation_name" required />
        </FormField>
        <FormField htmlFor="organisation_type" label="Organisation type">
          <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-pale" id="organisation_type" name="organisation_type" required defaultValue="">
            <option value="" disabled>Select a type</option>
            <option value="college">College or institution</option>
            <option value="school_junior_college">School or junior college</option>
            <option value="university">University</option>
            <option value="student_club">Student club or society</option>
            <option value="technical_society">Technical society</option>
            <option value="cultural_society">Cultural society</option>
            <option value="entrepreneurship_cell">Entrepreneurship cell</option>
            <option value="festival_committee">College festival committee</option>
            <option value="developer_community">Developer community</option>
            <option value="startup">Startup</option>
            <option value="nonprofit">Nonprofit or foundation</option>
            <option value="company">Company</option>
            <option value="research_organisation">Research organisation</option>
            <option value="training_organisation">Training or education organisation</option>
            <option value="independent_organiser">Independent event organiser</option>
            <option value="other">Other</option>
          </select>
        </FormField>
        <FormField htmlFor="official_email" label="Official email" hint="Use an address the organisation can verify.">
          <Input autoComplete="email" id="official_email" maxLength={254} name="official_email" required type="email" />
        </FormField>
        <FormField htmlFor="website_url" label="Official website" hint="Optional. If provided, it must use HTTPS.">
          <Input autoComplete="url" id="website_url" name="website_url" placeholder="https://organisation.example" type="url" />
        </FormField>
        <FormField htmlFor="state" label="State or union territory" hint="Optional. This is organisation profile information, not a verification result.">
          <Input autoComplete="address-level1" id="state" maxLength={100} name="state" />
        </FormField>
        <FormField htmlFor="city" label="City or district">
          <Input autoComplete="address-level2" id="city" maxLength={100} name="city" />
        </FormField>
        <FormField htmlFor="affiliated_college_search" label="College affiliation" hint="Optional. Search if this organisation is campus-affiliated.">
          <SearchableDirectoryCombobox
            endpoint="/api/onboarding/colleges"
            id="affiliated_college_search"
            label="Search college affiliations"
            onSelect={setAffiliatedCollege}
            placeholder="Search colleges and institutions"
            selected={affiliatedCollege}
          />
          <input name="affiliated_college_id" type="hidden" value={affiliatedCollege?.id ?? ""} />
          {affiliatedCollege && <button className="min-h-10 text-sm font-semibold text-brand-primary-contrast underline-offset-4 hover:underline" onClick={() => setAffiliatedCollege(null)} type="button">Remove college affiliation</button>}
        </FormField>
        <FormField htmlFor="representative_name" label="Authorised representative">
          <Input autoComplete="name" defaultValue={initialName} id="representative_name" maxLength={100} minLength={2} name="representative_name" required />
        </FormField>
        <FormField htmlFor="representative_role" label="Representative role">
          <Input autoComplete="organization-title" id="representative_role" maxLength={120} minLength={2} name="representative_role" placeholder="For example, club secretary" required />
        </FormField>
      </div>

      <FormField htmlFor="organisation_description" label="Organisation introduction" hint="Describe the group in up to 2,000 characters. Do not include identity document details.">
        <textarea className="min-h-28 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-pale" id="organisation_description" maxLength={2000} name="description" rows={4} />
      </FormField>

      <Card className="rounded-2xl border-brand-pale bg-brand-pale/60 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-primary-contrast"><ShieldCheck aria-hidden="true" className="size-5" /></span>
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
