"use client";

import { useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { ArrowLeft, ArrowRight, Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { saveStudentOnboardingAction, submitCollegeRequestAction, type OnboardingActionState } from "@/features/onboarding/actions";
import type { Database } from "@/types/database.types";

type College = Pick<Database["public"]["Tables"]["colleges"]["Row"], "id" | "name" | "city" | "state">;
type Branch = Pick<Database["public"]["Tables"]["academic_branches"]["Row"], "id" | "college_id" | "name">;
type Interest = Pick<Database["public"]["Tables"]["interests"]["Row"], "id" | "name">;

type StudentOnboardingFormProps = {
  colleges: College[];
  branches: Branch[];
  interests: Interest[];
  initialName: string;
  initialCollegeId: string;
  initialBranchId: string;
  initialAcademicYear: number | null;
  initialGraduationYear: number | null;
  initialInterestIds: string[];
  currentYear: number;
};

function Feedback({ state }: { state: OnboardingActionState }) {
  if (state.error) return <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{state.error}</p>;
  if (state.message) return <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{state.message}</p>;
  return null;
}

export function StudentOnboardingForm(props: StudentOnboardingFormProps) {
  const [state, formAction, pending] = useActionState(saveStudentOnboardingAction, {});
  const [step, setStep] = useState(1);
  const [collegeId, setCollegeId] = useState(props.initialCollegeId);
  const [branchId, setBranchId] = useState(props.initialBranchId);
  const [collegeSearch, setCollegeSearch] = useState("");
  const [branchSearch, setBranchSearch] = useState("");
  const [selectedInterests, setSelectedInterests] = useState(() => new Set(props.initialInterestIds));
  const [stepError, setStepError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const visibleColleges = useMemo(() => {
    const query = collegeSearch.trim().toLowerCase();
    if (!query) return props.colleges;
    return props.colleges.filter((college) => `${college.name} ${college.city ?? ""} ${college.state ?? ""}`.toLowerCase().includes(query));
  }, [collegeSearch, props.colleges]);
  const visibleBranches = useMemo(() => {
    const query = branchSearch.trim().toLowerCase();
    return props.branches.filter((branch) => branch.college_id === collegeId && (!query || branch.name.toLowerCase().includes(query)));
  }, [branchSearch, collegeId, props.branches]);

  function advance() {
    const fieldset = formRef.current?.querySelector<HTMLElement>(`[data-step="${step}"]`);
    const invalidField = fieldset?.querySelector<HTMLInputElement | HTMLSelectElement>("[required]:invalid");
    if (invalidField) {
      invalidField.reportValidity();
      return;
    }
    if (step === 2 && selectedInterests.size === 0) {
      setStepError("Choose at least one interest to continue.");
      return;
    }
    setStepError("");
    setStep((current) => Math.min(3, current + 1));
  }

  function toggleInterest(id: string) {
    setSelectedInterests((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < 12) next.add(id);
      return next;
    });
  }

  return (
    <form action={formAction} className="space-y-6" noValidate={false} ref={formRef}>
      <ol aria-label="Student profile setup progress" className="grid grid-cols-3 gap-2">
        {["Study details", "Interests", "Pilot terms"].map((label, index) => {
          const number = index + 1;
          const active = number === step;
          const complete = number < step;
          return (
            <li aria-current={active ? "step" : undefined} className={`rounded-xl px-3 py-3 text-center text-xs font-semibold sm:text-sm ${active ? "bg-brand-ink text-white" : complete ? "bg-violet-100 text-violet-900" : "bg-white text-slate-500"}`} key={label}>
              <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-white/15 align-middle">{complete ? <Check aria-hidden="true" className="size-3.5" /> : number}</span>
              {label}
            </li>
          );
        })}
      </ol>

      <fieldset data-step="1" hidden={step !== 1} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">Tell us what you’re studying</legend>
        <FormField htmlFor="display_name" label="Full name" hint="Use the name shown on your college ID.">
          <Input autoComplete="name" defaultValue={props.initialName} id="display_name" maxLength={100} minLength={2} name="display_name" required={step === 1} />
        </FormField>
        <FormField htmlFor="college_search" label="Find your college" hint="Search by college name, city or state. Only listed colleges can be selected.">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input autoComplete="off" className="pl-10" id="college_search" onChange={(event) => setCollegeSearch(event.target.value)} placeholder="Search colleges" type="search" value={collegeSearch} />
          </div>
        </FormField>
        <FormField htmlFor="college_id" label="College">
          <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" id="college_id" name="college_id" onChange={(event) => { setCollegeId(event.target.value); setBranchId(""); }} required={step === 1} value={collegeId}>
            <option value="">Choose a college</option>
            {visibleColleges.map((college) => <option key={college.id} value={college.id}>{college.name}{college.city ? ` · ${college.city}` : ""}</option>)}
          </select>
        </FormField>
        <FormField htmlFor="branch_search" label="Find your programme or branch">
          <Input autoComplete="off" disabled={!collegeId} id="branch_search" onChange={(event) => setBranchSearch(event.target.value)} placeholder="Search branches" type="search" value={branchSearch} />
        </FormField>
        <FormField htmlFor="branch_id" label="Programme or branch">
          <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" disabled={!collegeId} id="branch_id" name="branch_id" onChange={(event) => setBranchId(event.target.value)} required={step === 1} value={branchId}>
            <option value="">Choose a programme</option>
            {visibleBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
          {collegeId && visibleBranches.length === 0 && <p className="text-xs text-slate-500">No matching branches are listed for this college.</p>}
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField htmlFor="academic_year" label="Current academic year">
            <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" defaultValue={props.initialAcademicYear?.toString() ?? ""} id="academic_year" name="academic_year" required={step === 1}>
              <option value="">Choose year</option>
              {Array.from({ length: 8 }, (_, index) => index + 1).map((year) => <option key={year} value={year}>Year {year}</option>)}
            </select>
          </FormField>
          <FormField htmlFor="graduation_year" label="Expected graduation year">
            <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" defaultValue={props.initialGraduationYear?.toString() ?? ""} id="graduation_year" name="graduation_year" required={step === 1}>
              <option value="">Choose year</option>
              {Array.from({ length: 9 }, (_, index) => props.currentYear + index).map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </FormField>
        </div>
      </fieldset>

      <fieldset data-step="2" hidden={step !== 2} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">Choose what you want to explore</legend>
        <p className="text-sm leading-6 text-slate-600">Pick at least one interest. You can change these later.</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {props.interests.map((interest) => {
            const checked = selectedInterests.has(interest.id);
            return (
              <li key={interest.id}>
                <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium transition ${checked ? "border-violet-300 bg-violet-50 text-brand-ink" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
                  <input checked={checked} className="size-4 accent-brand-primary" name="interest_ids" onChange={() => toggleInterest(interest.id)} type="checkbox" value={interest.id} />
                  {interest.name}
                </label>
              </li>
            );
          })}
        </ul>
        {props.interests.length === 0 && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">No interests are available yet. Ask an administrator to add the initial options.</p>}
      </fieldset>

      <fieldset data-step="3" hidden={step !== 3} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">A note about this local pilot</legend>
        <Card className="rounded-2xl border-violet-100 bg-violet-50/60 p-5">
          <p className="text-sm font-semibold text-brand-ink">Provisional adult-only pilot</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">This local pilot is restricted to people aged 18 or older while the under-18 policy is reviewed. Zevunio stores this acknowledgement and its policy version, not your date of birth. This rule must be reviewed before production.</p>
        </Card>
        <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">
          <input className="mt-1 size-4 accent-brand-primary" name="adult_pilot_attested" required={step === 3} type="checkbox" />
          <span>I confirm that I am 18 or older and understand that this is a provisional pilot requirement.</span>
        </label>
      </fieldset>

      {stepError && <p className="text-sm text-rose-700" role="alert">{stepError}</p>}
      <Feedback state={state} />

      <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
        <Button className={step === 1 ? "invisible" : ""} disabled={pending || step === 1} onClick={() => { setStep((current) => Math.max(1, current - 1)); setStepError(""); }} type="button" variant="secondary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Back
        </Button>
        {step < 3 ? (
          <Button className="sm:ml-auto" onClick={advance} type="button">Continue <ArrowRight aria-hidden="true" className="size-4" /></Button>
        ) : (
          <Button className="sm:ml-auto" disabled={pending} type="submit">{pending ? "Saving profile…" : "Save profile"}</Button>
        )}
      </div>
      <p className="text-center text-xs leading-5 text-slate-500">Your academic details stay separate from reviewer-approved verification details.</p>
    </form>
  );
}

export function CollegeRequestForm() {
  const [state, formAction, pending] = useActionState(submitCollegeRequestAction, {});

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <FormField htmlFor="college_name" label="College name"><Input autoComplete="organization" id="college_name" maxLength={200} minLength={3} name="college_name" required /></FormField>
      <FormField htmlFor="college_website" label="Official website" hint="Optional. Use an HTTPS address."><Input autoComplete="url" id="college_website" name="college_website" placeholder="https://college.example" type="url" /></FormField>
      <FormField htmlFor="college_state" label="State or union territory"><Input autoComplete="address-level1" id="college_state" maxLength={100} minLength={2} name="college_state" required /></FormField>
      <FormField htmlFor="college_city" label="City"><Input autoComplete="address-level2" id="college_city" maxLength={100} minLength={2} name="college_city" required /></FormField>
      <div className="sm:col-span-2"><Feedback state={state} /></div>
      <div className="sm:col-span-2"><Button disabled={pending} type="submit" variant="secondary">{pending ? "Submitting…" : "Request a college listing"}</Button></div>
    </form>
  );
}
