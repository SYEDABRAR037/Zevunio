"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useActionState } from "react";
import { ArrowLeft, ArrowRight, Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  saveStudentOnboardingAction,
  saveStudentOnboardingDraftAction,
  submitCollegeRequestAction,
  type OnboardingActionState,
} from "@/features/onboarding/actions";
import { SearchableDirectoryCombobox, type DirectoryOption } from "@/features/onboarding/searchable-directory-combobox";
import type { Database } from "@/types/database.types";

type Interest = Pick<Database["public"]["Tables"]["interests"]["Row"], "id" | "name">;

type StudentOnboardingFormProps = {
  initialCollege: DirectoryOption | null;
  initialProgramme: DirectoryOption | null;
  interests: Interest[];
  initialName: string;
  initialAcademicYear: number | null;
  initialGraduationYear: number | null;
  initialInterestIds: string[];
  currentYear: number;
};

function Feedback({ state }: { state: OnboardingActionState }) {
  if (state.error) return <p aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{state.error}</p>;
  if (state.message) return <p aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{state.message}</p>;
  return null;
}

function locationLabel(option: DirectoryOption | null) {
  return option ? [option.city, option.district && option.district !== option.city ? option.district : null, option.state].filter(Boolean).join(", ") : "";
}

export function StudentOnboardingForm(props: StudentOnboardingFormProps) {
  const [state, formAction, pending] = useActionState(saveStudentOnboardingAction, {});
  const [step, setStep] = useState(1);
  const [college, setCollege] = useState<DirectoryOption | null>(props.initialCollege);
  const [programme, setProgramme] = useState<DirectoryOption | null>(props.initialProgramme);
  const [collegeQuery, setCollegeQuery] = useState("");
  const [programmeQuery, setProgrammeQuery] = useState("");
  const [programmeResultCount, setProgrammeResultCount] = useState<number | null>(null);
  const [showProgrammeRequest, setShowProgrammeRequest] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState(() => new Set(props.initialInterestIds));
  const [stepError, setStepError] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [showCollegeRequest, setShowCollegeRequest] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const collegeId = college?.id ?? "";
  const maximumAcademicYear = programme?.duration_years ?? 8;
  const graduationYears = Array.from({ length: Math.min(maximumAcademicYear, 8) + 1 }, (_, index) => props.currentYear + index);
  const handleProgrammeResults = useCallback((count: number) => setProgrammeResultCount(count), []);

  function focusFirst(id: string) {
    document.getElementById(id)?.focus();
  }

  async function saveDraft() {
    if (!formRef.current) return null;
    setSavingDraft(true);
    setDraftMessage("");
    const result = await saveStudentOnboardingDraftAction(new FormData(formRef.current));
    setSavingDraft(false);
    if (result.error) {
      setStepError(result.error);
      return false;
    }
    setStepError("");
    setDraftMessage("Progress saved. You can return to this setup later.");
    return true;
  }

  async function advance() {
    if (step === 1) {
      const fullName = (formRef.current?.elements.namedItem("display_name") as HTMLInputElement | null)?.value.trim() ?? "";
      const academicYear = Number((formRef.current?.elements.namedItem("academic_year") as HTMLSelectElement | null)?.value);
      const graduationYear = Number((formRef.current?.elements.namedItem("graduation_year") as HTMLSelectElement | null)?.value);
      if (fullName.length < 2 || fullName.length > 100) {
        setStepError("Enter your full name using 2 to 100 characters.");
        focusFirst("display_name");
        return;
      }
      if (!college) {
        setStepError("Search for and select your institution from the directory.");
        inputRef.current?.focus();
        return;
      }
      if (!programme) {
        setStepError("Search for and select a programme.");
        focusFirst("programme_search");
        return;
      }
      if (!Number.isInteger(academicYear) || academicYear < 1 || academicYear > maximumAcademicYear) {
        setStepError(`Choose your current year of study from 1 to ${maximumAcademicYear}.`);
        focusFirst("academic_year");
        return;
      }
      if (!Number.isInteger(graduationYear) || graduationYear < props.currentYear || graduationYear > props.currentYear + maximumAcademicYear) {
        setStepError("Choose an expected graduation year that fits your selected programme’s typical duration.");
        focusFirst("graduation_year");
        return;
      }
      const saved = await saveDraft();
      if (saved) setStep(2);
      return;
    }

    if (step === 2) {
      if (selectedInterests.size === 0) {
        setStepError("Choose at least one interest to continue.");
        return;
      }
      const saved = await saveDraft();
      if (saved) setStep(3);
      return;
    }
    setStep((current) => Math.min(3, current + 1));
  }

  function toggleInterest(id: string) {
    setSelectedInterests((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < 12) next.add(id);
      return next;
    });
    setDraftMessage("");
  }

  return (
    <form action={formAction} className="space-y-6" noValidate ref={formRef}>
      <ol aria-label="Student profile setup progress" className="grid grid-cols-3 gap-2">
        {["Study details", "Interests", "Pilot terms"].map((label, index) => {
          const number = index + 1;
          const active = number === step;
          const complete = number < step;
          return (
            <li aria-current={active ? "step" : undefined} className={`rounded-xl px-2 py-3 text-center text-xs font-semibold sm:px-3 sm:text-sm ${active ? "bg-brand-ink text-white" : complete ? "bg-violet-100 text-violet-900" : "bg-white text-slate-500"}`} key={label}>
              <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-white/15 align-middle">{complete ? <Check aria-hidden="true" className="size-3.5" /> : number}</span>
              {label}
            </li>
          );
        })}
      </ol>

      <fieldset data-step="1" hidden={step !== 1} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">Tell us what you’re studying</legend>
        <FormField htmlFor="display_name" label="Full name (required)" hint="Use the name shown on your college ID. This is student-claimed until it is reviewed.">
          <Input autoComplete="name" defaultValue={props.initialName} id="display_name" maxLength={100} minLength={2} name="display_name" required />
        </FormField>

        <FormField htmlFor="college_search" label="College or institution (required)" hint="Search by name, verified abbreviation, city, district or state.">
          <SearchableDirectoryCombobox
            endpoint="/api/onboarding/colleges"
            id="college_search"
            label="Search colleges and institutions"
            onInputRef={(element) => { inputRef.current = element; }}
            onQueryChange={setCollegeQuery}
            onSelect={(option) => { setCollege(option); setProgramme(null); setProgrammeQuery(""); setProgrammeResultCount(null); setDraftMessage(""); }}
            placeholder="Search institutions across India"
            selected={college}
          />
          <input name="college_id" type="hidden" value={collegeId} />
          {college && <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-600" role="status"><MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand-primary" /><span>Selected: <strong className="text-brand-ink">{college.name}</strong>{locationLabel(college) ? ` · ${locationLabel(college)}` : ""}</span></p>}
          <button
            aria-controls="college-request-form"
            aria-expanded={showCollegeRequest}
            className="mt-2 min-h-9 text-left text-sm font-semibold text-brand-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            onClick={() => setShowCollegeRequest((open) => !open)}
            type="button"
          >
            Can’t find your college? Request to add it.
          </button>
          {showCollegeRequest && (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-4" id="college-request-form">
              <p className="mb-4 text-sm leading-6 text-slate-600">A reviewer checks requests against official sources before adding an institution. This request does not verify your student identity.</p>
              <CollegeRequestForm key={college?.id ?? collegeQuery} initialName={college?.name ?? collegeQuery} />
            </div>
          )}
        </FormField>

        <FormField htmlFor="programme_search" label="Programme or branch (required)" hint="Institution-specific options are identified. General directory options describe common programmes and are not a claim that your institution offers them.">
          <SearchableDirectoryCombobox
            disabled={!collegeId}
            endpoint={`/api/onboarding/programmes?collegeId=${encodeURIComponent(collegeId)}`}
            id="programme_search"
            label="Search programmes and branches"
            onQueryChange={(query) => { setProgrammeQuery(query); setProgrammeResultCount(null); setShowProgrammeRequest(false); }}
            onResultsCountChange={handleProgrammeResults}
            onSelect={(option) => {
              setProgramme(option);
              setProgrammeResultCount(null);
              setShowProgrammeRequest(false);
              if (option) setProgrammeQuery("");
            }}
            placeholder={collegeId ? "Search programmes or branches" : "Choose an institution first"}
            selected={programme}
          />
          <input name="branch_id" type="hidden" value={programme?.id ?? ""} />
          {programme && <p className="mt-2 text-xs leading-5 text-slate-600">{programme.is_general ? "General programme directory. Confirm your programme with your institution." : "Listed for the selected institution."}</p>}
          {college && programmeQuery.trim().length >= 2 && programmeResultCount === 0 && (
            <div className="mt-2">
              <button aria-controls="programme-request-form" aria-expanded={showProgrammeRequest} className="min-h-9 text-left text-sm font-semibold text-brand-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary" onClick={() => setShowProgrammeRequest((open) => !open)} type="button">Can’t find your programme? Request it for review.</button>
              {showProgrammeRequest && <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4" id="programme-request-form">
                <p className="mb-4 text-sm leading-6 text-slate-600">A reviewer checks the programme against official institution sources. Requests remain pending and do not verify your affiliation.</p>
                <AcademicProgrammeRequestForm collegeId={college.id} key={`${college.id}:${programmeQuery}`} initialName={programmeQuery} />
              </div>}
            </div>
          )}
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField htmlFor="academic_year" label="Current academic year (required)">
            <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" defaultValue={props.initialAcademicYear?.toString() ?? ""} id="academic_year" name="academic_year" required>
              <option value="">Choose year</option>
              {Array.from({ length: maximumAcademicYear }, (_, index) => index + 1).map((year) => <option key={year} value={year}>Year {year}</option>)}
            </select>
          </FormField>
          <FormField htmlFor="graduation_year" label="Expected graduation year (required)">
            <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" defaultValue={props.initialGraduationYear?.toString() ?? ""} id="graduation_year" name="graduation_year" required>
              <option value="">Choose year</option>
              {graduationYears.map((year) => <option key={year} value={year}>{year}</option>)}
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
          <input className="mt-1 size-4 accent-brand-primary" name="adult_pilot_attested" required type="checkbox" />
          <span>I confirm that I am 18 or older and understand that this is a provisional pilot requirement. <span aria-label="required">(required)</span></span>
        </label>
      </fieldset>

      {stepError && <p className="text-sm text-rose-700" role="alert">{stepError}</p>}
      {draftMessage && <p className="text-sm text-emerald-800" role="status">{draftMessage}</p>}
      <Feedback state={state} />

      <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
        <Button className={step === 1 ? "invisible" : ""} disabled={pending || savingDraft || step === 1} onClick={() => { setStep((current) => Math.max(1, current - 1)); setStepError(""); }} type="button" variant="secondary">
          <ArrowLeft aria-hidden="true" className="size-4" />Back
        </Button>
        {step < 3 ? (
          <Button className="sm:ml-auto" disabled={pending || savingDraft} onClick={advance} type="button">
            {savingDraft ? "Saving progress…" : "Continue"}{!savingDraft && <ArrowRight aria-hidden="true" className="size-4" />}
          </Button>
        ) : (
          <Button className="sm:ml-auto" disabled={pending || savingDraft} type="submit">{pending ? "Saving profile…" : "Save profile"}</Button>
        )}
      </div>
      <p className="text-center text-xs leading-5 text-slate-500">Your academic details stay separate from reviewer-approved verification details.</p>
    </form>
  );
}

export function CollegeRequestForm({ initialName }: { initialName: string }) {
  const [state, setState] = useState<OnboardingActionState>({});
  const [pending, startTransition] = useTransition();
  const requestFormRef = useRef<HTMLDivElement>(null);

  function submitRequest() {
    if (!requestFormRef.current) return;
    const formData = new FormData();
    for (const input of requestFormRef.current.querySelectorAll<HTMLInputElement>("input[name]")) {
      formData.append(input.name, input.value);
    }
    startTransition(async () => {
      setState(await submitCollegeRequestAction({}, formData));
    });
  }

  return (
    <div aria-label="Request to add an institution" className="grid gap-4 sm:grid-cols-2" onKeyDown={(event) => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
        event.preventDefault();
        submitRequest();
      }
    }} ref={requestFormRef} role="group">
      <FormField htmlFor="college_name" label="Institution name (required)">
        <Input autoComplete="organization" defaultValue={initialName} id="college_name" maxLength={200} minLength={3} name="college_name" required />
      </FormField>
      <FormField htmlFor="college_state" label="State or union territory (required)">
        <Input autoComplete="address-level1" id="college_state" maxLength={100} minLength={2} name="college_state" required />
      </FormField>
      <FormField htmlFor="college_city" label="City (required)">
        <Input autoComplete="address-level2" id="college_city" maxLength={100} minLength={2} name="college_city" required />
      </FormField>
      <FormField htmlFor="college_website" label="Official website" hint="Optional. Use an HTTPS address.">
        <Input autoComplete="url" id="college_website" name="college_website" placeholder="https://institution.edu.in" type="url" />
      </FormField>
      <div className="sm:col-span-2"><Feedback state={state} /></div>
      <div className="sm:col-span-2"><Button disabled={pending} onClick={submitRequest} type="button" variant="secondary">{pending ? "Submitting request…" : "Submit institution request"}</Button></div>
    </div>
  );
}

function AcademicProgrammeRequestForm({ collegeId, initialName }: { collegeId: string; initialName: string }) {
  const [state, setState] = useState<OnboardingActionState>({});
  const [pending, setPending] = useState(false);
  const requestFormRef = useRef<HTMLDivElement>(null);

  async function submitRequest() {
    if (!requestFormRef.current || pending) return;
    const values = new FormData();
    for (const control of requestFormRef.current.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]")) {
      values.set(control.name, control.value);
    }
    const programmeName = String(values.get("programme_name") ?? "").trim();
    const discipline = String(values.get("discipline") ?? "");
    if (programmeName.length < 3 || !discipline) {
      setState({ error: "Enter a programme name and choose its broad discipline." });
      return;
    }
    setPending(true);
    setState({});
    try {
      const response = await fetch("/api/onboarding/programme-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collegeId, programmeName, discipline }),
      });
      const result = await response.json() as { message?: string; error?: string };
      setState(response.ok
        ? { message: result.message ?? "Programme request submitted for reviewer checks." }
        : { error: result.error ?? "We couldn’t submit this request. Try again." });
    } catch {
      setState({ error: "We couldn’t reach the server. Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div aria-label="Request to add a programme" className="grid gap-4 sm:grid-cols-2" onKeyDown={(event) => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
        event.preventDefault();
        void submitRequest();
      }
    }} ref={requestFormRef} role="group">
      <FormField htmlFor="programme_request_name" label="Programme name (required)">
        <Input autoComplete="off" defaultValue={initialName} id="programme_request_name" maxLength={160} minLength={3} name="programme_name" required />
      </FormField>
      <label className="grid gap-2 text-sm font-medium text-slate-700" htmlFor="programme_request_discipline">Broad discipline (required)
        <select aria-label="Broad discipline (required)" className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100" defaultValue="" id="programme_request_discipline" name="discipline" required>
          <option value="">Choose a discipline</option>
          <option value="engineering">Engineering and technology</option><option value="science">Science</option>
          <option value="commerce">Commerce</option><option value="arts">Arts</option>
          <option value="management">Management</option><option value="law">Law</option>
          <option value="medicine">Medicine and health</option><option value="design">Design</option>
          <option value="architecture">Architecture</option><option value="education">Education</option>
          <option value="humanities">Humanities and social sciences</option><option value="other">Other</option>
        </select>
      </label>
      <div className="sm:col-span-2"><Feedback state={state} /></div>
      <div className="sm:col-span-2"><Button disabled={pending} onClick={() => void submitRequest()} type="button" variant="secondary">{pending ? "Submitting request…" : "Submit programme request"}</Button></div>
    </div>
  );
}
