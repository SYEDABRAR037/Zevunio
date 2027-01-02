"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SearchableDirectoryCombobox, type DirectoryOption } from "@/features/onboarding/searchable-directory-combobox";

function ReviewSubmitButton() {
  const { pending } = useFormStatus();
  return <Button disabled={pending} type="submit"><ShieldCheck aria-hidden="true" className="size-4" />{pending ? "Saving decision…" : "Approve for one year"}</Button>;
}

export function StudentReviewApprovalForm({
  userId,
  requiresAssociation,
  action,
}: {
  userId: string;
  requiresAssociation: boolean;
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [canonicalCollege, setCanonicalCollege] = useState<DirectoryOption | null>(null);
  const [createInstitution, setCreateInstitution] = useState(false);

  return (
    <form action={action} className="grid gap-4 border-t border-slate-100 pt-5">
      <input name="userId" type="hidden" value={userId} />
      <input name="decision" type="hidden" value="approved" />
      {requiresAssociation && <fieldset className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
        <legend className="px-1 text-sm font-semibold text-brand-ink">Confirm the institution from the student’s claim</legend>
        <p className="text-sm leading-6 text-slate-700">Choose a sourced institution record, or create a restricted reference record after checking an official source. The student’s details remain private until this review.</p>
        <FormField htmlFor={`review_institution_${userId}`} label="Associate with an existing institution">
          <SearchableDirectoryCombobox
            endpoint="/api/admin/institutions"
            id={`review_institution_${userId}`}
            label="Search canonical institutions"
            onSelect={(option) => { setCanonicalCollege(option); if (option) setCreateInstitution(false); }}
            placeholder="Search the verified reference directory"
            selected={canonicalCollege}
          />
        </FormField>
        <input name="canonicalCollegeId" type="hidden" value={canonicalCollege?.id ?? ""} />
        <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
          <input checked={createInstitution} className="mt-1 size-4 accent-brand-primary" name="createInstitution" onChange={(event) => { setCreateInstitution(event.target.checked); if (event.target.checked) setCanonicalCollege(null); }} type="checkbox" />
          <span>Create a sourced directory record from the reviewed details</span>
        </label>
        {createInstitution && <FormField htmlFor={`review_institution_source_${userId}`} label="Official source URL (required)" hint="Use an official institution or government source. The URL is stored as provenance.">
          <Input autoComplete="url" id={`review_institution_source_${userId}`} name="sourceUrl" placeholder="https://official-institution-or-government.example" required type="url" />
        </FormField>}
        {!createInstitution && <input name="sourceUrl" type="hidden" value="" />}
      </fieldset>}
      {!requiresAssociation && <><input name="canonicalCollegeId" type="hidden" value="" /><input name="createInstitution" type="hidden" value="" /><input name="sourceUrl" type="hidden" value="" /></>}
      <label className="flex items-start gap-3 text-sm leading-5 text-slate-700">
        <input className="mt-1 size-4 accent-brand-primary" name="academicDetailsConfirmed" required type="checkbox" />
        <span>I compared the submitted image with the institution and academic details shown above.</span>
      </label>
      <div className="flex justify-end"><ReviewSubmitButton /></div>
    </form>
  );
}
