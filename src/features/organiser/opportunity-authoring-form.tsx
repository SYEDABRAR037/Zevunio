"use client";

import { useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { HostInstitutionPicker } from "@/features/opportunities/host-institution-picker";
import { EligibilityBuilder } from "@/features/organiser/eligibility-builder";
import { saveOrganiserOpportunityAction, type OrganiserActionState } from "@/features/organiser/actions";

type Option = { id: string; name: string; category_id?: string; typical_duration_years?: number | null };
export type OpportunityFormValues = {
  id?: string;
  status?: string;
  title?: string;
  description?: string;
  category_id?: string;
  opportunity_type_id?: string | null;
  host_name?: string | null;
  host_institution_id?: string | null;
  registration_url?: string;
  official_url?: string | null;
  source_url?: string | null;
  registration_deadline?: string;
  registration_opens_at?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  participation_format?: string;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  venue?: string | null;
  registration_fee?: number;
  prize_information?: string | null;
  participation_mode?: string;
  minimum_team_size?: number | null;
  maximum_team_size?: number | null;
  eligibility_scope?: string;
  eligible_education_levels?: string[];
  eligible_years_by_level?: Record<string, number[]>;
  eligible_course_ids?: string[];
  eligible_branch_ids?: string[];
  eligible_states?: string[];
  eligible_colleges?: { id: string; name: string; city: string | null; district: string | null; state: string | null }[];
  custom_eligibility?: string;
  interest_ids?: string[];
  skill_ids?: string[];
  banner_present?: boolean;
  banner_url?: string | null;
  banner_alt_text?: string | null;
  host_institution?: { id: string; name: string; city: string | null; district: string | null; state: string | null } | null;
};

const initialState: OrganiserActionState = {};
const authoringSteps = ["Opportunity", "Registration and benefits", "Dates and location", "Eligibility", "Media and discovery", "Preview and submit"];

type ReviewSummary = {
  title: string;
  host: string;
  category: string;
  type: string;
  registrationHost: string;
  deadline: string;
  participation: string;
  eligibility: string;
};

function formatDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date).replace(", ", "T");
}

export function OpportunityAuthoringForm({
  organisationId,
  values = {},
  categories,
  types,
  courses,
  branches,
  states,
  interests,
  skills,
  canPublish,
  mediaUploadsEnabled,
}: {
  organisationId: string;
  values?: OpportunityFormValues;
  categories: Option[];
  types: Option[];
  courses: Option[];
  branches: Option[];
  states: string[];
  interests: Option[];
  skills: Option[];
  canPublish: boolean;
  mediaUploadsEnabled: boolean;
}) {
  const [state, action, pending] = useActionState(saveOrganiserOpportunityAction, initialState);
  const [hostName, setHostName] = useState(values.host_name ?? "");
  const [bannerPreview, setBannerPreview] = useState(values.banner_url ?? null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [bannerError, setBannerError] = useState("");
  const [bannerAltText, setBannerAltText] = useState(values.banner_alt_text ?? "");
  const [activeStep, setActiveStep] = useState(0);
  const [reviewSummary, setReviewSummary] = useState<ReviewSummary | null>(null);
  const stepPanels = useRef<Array<HTMLDivElement | null>>([]);
  const formRef = useRef<HTMLFormElement | null>(null);
  const pendingInvalidStep = useRef<number | null>(null);
  const previewObjectUrl = useRef<string | null>(null);
  const submittedFieldValues = useRef<Array<[string, string]>>([]);
  const revision = values.status === "published";
  const stepPanelIndexes = useMemo(() => revision ? [0, 1, 2, 5] : [0, 1, 2, 3, 4, 5], [revision]);
  const steps = useMemo(() => revision ? [authoringSteps[0], authoringSteps[1], authoringSteps[2], authoringSteps[5]] : authoringSteps, [revision]);

  useEffect(() => {
    if (pendingInvalidStep.current !== activeStep) return;
    const panelIndex = stepPanelIndexes[activeStep];
    const invalid = stepPanels.current[panelIndex]?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(":invalid");
    pendingInvalidStep.current = null;
    if (invalid) {
      invalid.focus();
      invalid.reportValidity();
    }
  }, [activeStep, stepPanelIndexes]);

  useEffect(() => {
    if (!state.error || submittedFieldValues.current.length === 0 || !formRef.current) return;
    const fields = submittedFieldValues.current;
    const valuesByName = new Map<string, string[]>();
    for (const [name, value] of fields) valuesByName.set(name, [...(valuesByName.get(name) ?? []), value]);
    formRef.current.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("[name]").forEach((control) => {
      // The submitter is intentionally absent from new FormData(form). Keep
      // button values intact so a retry still carries its draft/publish intent.
      if (control instanceof HTMLButtonElement) return;
      if (control instanceof HTMLInputElement && control.type === "file") return;
      const selected = valuesByName.get(control.name) ?? [];
      if (control instanceof HTMLInputElement && (control.type === "checkbox" || control.type === "radio")) {
        control.checked = selected.includes(control.value);
      } else if (control instanceof HTMLSelectElement && control.multiple) {
        [...control.options].forEach((option) => { option.selected = selected.includes(option.value); });
      } else {
        control.value = selected.at(-1) ?? "";
      }
    });
    submittedFieldValues.current = [];
  }, [state]);

  useEffect(() => () => {
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
  }, []);

  function reviewValues() {
    if (!formRef.current) return null;
    const formData = new FormData(formRef.current);
    const read = (name: string) => String(formData.get(name) ?? "").trim();
    const category = categories.find((item) => item.id === read("category_id"))?.name ?? "Not selected";
    const opportunityType = types.find((item) => item.id === read("opportunity_type_id"))?.name ?? "Not selected";
    const participation = read("participation_format");
    const mode = read("participation_mode");
    const registrationUrl = read("registration_url");
    let registrationHost = "Not provided";
    try { registrationHost = new URL(registrationUrl).hostname; } catch { /* Server validation reports malformed destinations. */ }
    const deadlineValue = read("registration_deadline");
    let deadline = "Not provided";
    if (deadlineValue) {
      const date = new Date(`${deadlineValue}:00+05:30`);
      if (Number.isFinite(date.getTime())) deadline = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date);
    }
    return {
      title: read("title") || "Untitled opportunity",
      host: read("host_name") || "Host not provided",
      category,
      type: opportunityType,
      registrationHost,
      deadline,
      participation: [participation, mode].filter(Boolean).join(" · ") || "Not selected",
      eligibility: revision || read("eligibility_scope") !== "restricted" ? "Open to students who meet Zevunio's platform requirements." : "Restricted criteria configured; students will be matched against reviewer-approved academic information.",
    };
  }

  function continueStep() {
    if (activeStep === 4 && bannerError) return;
    const panelIndex = stepPanelIndexes[activeStep];
    const invalid = stepPanels.current[panelIndex]?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(":invalid");
    if (invalid) {
      invalid.focus();
      invalid.reportValidity();
      return;
    }
    if (activeStep === steps.length - 2) setReviewSummary(reviewValues());
    setActiveStep((current) => Math.min(current + 1, steps.length - 1));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (bannerError) {
      event.preventDefault();
      setActiveStep(revision ? 3 : 4);
      return;
    }
    const invalidIndex = stepPanelIndexes.findIndex((panelIndex) => Boolean(stepPanels.current[panelIndex]?.querySelector(":invalid")));
    if (invalidIndex < 0) {
      submittedFieldValues.current = [...new FormData(event.currentTarget).entries()]
        .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[0] !== "banner_file" && !entry[0].startsWith("$ACTION_"));
      return;
    }
    event.preventDefault();
    pendingInvalidStep.current = invalidIndex;
    setActiveStep(invalidIndex);
    if (invalidIndex === activeStep) {
      const invalid = stepPanels.current[stepPanelIndexes[invalidIndex]]?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(":invalid");
      pendingInvalidStep.current = null;
      invalid?.focus();
      invalid?.reportValidity();
    }
  }

  return (
    <form action={action} className="space-y-7" noValidate onSubmit={handleSubmit} ref={formRef}>
      <input name="organisation_id" type="hidden" value={organisationId} />
      {values.id && <input name="opportunity_id" type="hidden" value={values.id} />}
      {revision && <input name="intent" type="hidden" value="revision" />}
      <section aria-label="Opportunity authoring progress" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <p aria-live="polite" className="text-sm font-semibold text-brand-ink" role="status">Step {activeStep + 1} of {steps.length}: {steps[activeStep]}</p>
        <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {steps.map((step, index) => <li key={`${index}-${step}`}><button aria-current={index === activeStep ? "step" : undefined} className={`min-h-10 w-full rounded-lg px-2 text-left text-xs font-semibold ${index === activeStep ? "bg-brand-pale text-brand-primary-contrast" : index < activeStep ? "bg-slate-100 text-slate-700 hover:bg-slate-200" : "bg-slate-50 text-slate-400"}`} disabled={index > activeStep} onClick={() => setActiveStep(index)} type="button"><span aria-hidden="true" className="mr-1">{index + 1}.</span>{step}</button></li>)}
        </ol>
      </section>
      <div hidden={activeStep !== 0} ref={(element) => { stepPanels.current[0] = element; }}>
      <Card className="rounded-2xl p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Opportunity details</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Add accurate public information. Registration stays on the official external site.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <FormField htmlFor="title" label="Opportunity title"><Input autoComplete="off" defaultValue={values.title ?? ""} id="title" maxLength={240} minLength={5} name="title" required /></FormField>
          <FormField htmlFor="host_name" label="Hosting organisation or institution"><Input onChange={(event) => setHostName(event.target.value)} value={hostName} id="host_name" maxLength={200} name="host_name" required /></FormField>
          <FormField htmlFor="category_id" label="Category">
            <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base" defaultValue={values.category_id ?? ""} id="category_id" name="category_id" required>
              <option value="" disabled>Choose a category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </FormField>
          <FormField htmlFor="opportunity_type_id" label="Opportunity type">
            <select className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base" defaultValue={values.opportunity_type_id ?? ""} id="opportunity_type_id" name="opportunity_type_id" required>
              <option value="" disabled>Choose a type</option>{categories.map((category) => <optgroup key={category.id} label={category.name}>{types.filter((item) => item.category_id === category.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>)}
            </select>
          </FormField>
          <div className="sm:col-span-2"><FormField htmlFor="description" label="Description"><textarea className="min-h-40 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base leading-6" defaultValue={values.description ?? ""} id="description" maxLength={30000} minLength={20} name="description" required rows={7} /></FormField></div>
          <div className="sm:col-span-2"><HostInstitutionPicker endpoint="/api/organiser/institutions" initialSelected={values.host_institution ?? null} onSelect={(institution) => { if (institution) setHostName(institution.name); }} /></div>
        </div>
      </Card>
      </div>

      <div hidden={activeStep !== 1} ref={(element) => { stepPanels.current[1] = element; }}>
      <Card className="rounded-2xl p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Registration and benefits</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Zevunio does not collect registration details or payment. Students follow the official destination.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <FormField htmlFor="official_url" label="Official event website"><Input defaultValue={values.official_url ?? ""} id="official_url" name="official_url" placeholder="https://…" type="url" /></FormField>
          <FormField htmlFor="source_url" label="Source URL"><Input defaultValue={values.source_url ?? ""} id="source_url" name="source_url" placeholder="https://…" type="url" /></FormField>
          <FormField htmlFor="registration_url" label="External registration URL"><Input defaultValue={values.registration_url ?? ""} id="registration_url" name="registration_url" placeholder="https://…" required type="url" /></FormField>
          <FormField htmlFor="registration_fee" label="Fee (INR)"><Input defaultValue={values.registration_fee ?? 0} id="registration_fee" min="0" name="registration_fee" step="0.01" type="number" /></FormField>
          <FormField htmlFor="prize_information" label="Prize, stipend or benefit"><Input defaultValue={values.prize_information ?? ""} id="prize_information" maxLength={5000} name="prize_information" /></FormField>
        </div>
      </Card>
      </div>

      <div hidden={activeStep !== 2} ref={(element) => { stepPanels.current[2] = element; }}>
      <Card className="rounded-2xl p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Dates and participation</h2>
        <p className="mt-1 text-sm text-slate-600">Times are interpreted as India Standard Time (IST). Internship and scholarship event dates may be left blank.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <FormField htmlFor="registration_opens_at" label="Registration opens"><Input defaultValue={formatDateTime(values.registration_opens_at)} id="registration_opens_at" name="registration_opens_at" type="datetime-local" /></FormField>
          <FormField htmlFor="registration_deadline" label="Registration deadline"><Input defaultValue={formatDateTime(values.registration_deadline)} id="registration_deadline" name="registration_deadline" required type="datetime-local" /></FormField>
          <FormField htmlFor="starts_at" label="Event or programme starts"><Input defaultValue={formatDateTime(values.starts_at)} id="starts_at" name="starts_at" type="datetime-local" /></FormField>
          <FormField htmlFor="ends_at" label="Event or programme ends"><Input defaultValue={formatDateTime(values.ends_at)} id="ends_at" name="ends_at" type="datetime-local" /></FormField>
          <FormField htmlFor="participation_format" label="Participation mode"><select className="min-h-12 w-full rounded-xl border border-slate-300 px-3" defaultValue={values.participation_format ?? "online"} id="participation_format" name="participation_format"><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></FormField>
          <FormField htmlFor="participation_mode" label="Individual or team"><select className="min-h-12 w-full rounded-xl border border-slate-300 px-3" defaultValue={values.participation_mode ?? "individual"} id="participation_mode" name="participation_mode"><option value="individual">Individual</option><option value="team">Team</option><option value="either">Individual or team</option></select></FormField>
          <FormField htmlFor="minimum_team_size" label="Minimum team size"><Input defaultValue={values.minimum_team_size ?? ""} id="minimum_team_size" max="100" min="1" name="minimum_team_size" type="number" /></FormField>
          <FormField htmlFor="maximum_team_size" label="Maximum team size"><Input defaultValue={values.maximum_team_size ?? ""} id="maximum_team_size" max="100" min="1" name="maximum_team_size" type="number" /></FormField>
          <FormField htmlFor="state" label="State"><Input defaultValue={values.state ?? ""} id="state" maxLength={100} name="state" list="organiser-indian-states" /><datalist id="organiser-indian-states">{states.map((item) => <option key={item} value={item} />)}</datalist></FormField>
          <FormField htmlFor="district" label="District"><Input defaultValue={values.district ?? ""} id="district" maxLength={120} name="district" /></FormField>
          <FormField htmlFor="city" label="City"><Input defaultValue={values.city ?? ""} id="city" maxLength={100} name="city" /></FormField>
          <div className="sm:col-span-2 lg:col-span-3"><FormField htmlFor="venue" label="Venue"><Input defaultValue={values.venue ?? ""} id="venue" maxLength={200} name="venue" /></FormField></div>
        </div>
      </Card>
      </div>

      <div hidden={revision || activeStep !== 3} ref={(element) => { stepPanels.current[3] = element; }}>
      {!revision && <Card className="rounded-2xl p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Eligibility</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Select unrestricted or add supported conditions. Conditions are combined with AND; alternatives within a condition are OR. Additional text requires student self-assessment.</p>
        <fieldset className="mt-5 space-y-3"><legend className="text-sm font-semibold text-brand-ink">Who can participate?</legend>
          <label className="flex items-center gap-2 text-sm"><input defaultChecked={(values.eligibility_scope ?? "unrestricted") === "unrestricted"} name="eligibility_scope" type="radio" value="unrestricted" />Open to all eligible Zevunio students</label>
          <label className="flex items-center gap-2 text-sm"><input defaultChecked={values.eligibility_scope === "restricted"} name="eligibility_scope" type="radio" value="restricted" />Add academic or location restrictions</label>
        </fieldset>
        <EligibilityBuilder
          branches={branches}
          courses={courses}
          indianStates={states}
          levels={values.eligible_education_levels}
          yearsByLevel={values.eligible_years_by_level}
          courseIds={values.eligible_course_ids}
          branchIds={values.eligible_branch_ids}
          states={values.eligible_states}
          institutions={values.eligible_colleges}
        />
        <div className="mt-5"><FormField htmlFor="custom_eligibility" label="Additional requirements for student self-assessment" hint="These notes are not automatically verified and cannot change academic eligibility."><textarea className="min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2" defaultValue={values.custom_eligibility ?? ""} id="custom_eligibility" maxLength={500} name="custom_eligibility" rows={3} /></FormField></div>
      </Card>}
      </div>

      <div hidden={revision || activeStep !== 4} ref={(element) => { stepPanels.current[4] = element; }}>
      {!revision && <Card className="rounded-2xl p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Media and discovery signals</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Add an accessible event image and discovery tags. Images are decoded and re-encoded by the local server before private Storage upload.</p>
        <div className="mt-5 grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="space-y-4">
            {mediaUploadsEnabled ? <FormField htmlFor="banner_file" label="Opportunity poster or cover image (optional)" hint="JPEG, PNG or WebP · up to 5 MB. Real production uploads remain disabled.">
              <input accept="image/jpeg,image/png,image/webp" className="block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-pale file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-primary-contrast" id="banner_file" name="banner_file" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                setBannerError("");
                if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
                previewObjectUrl.current = null;
                if (!file) { setBannerPreview(removeBanner ? null : values.banner_url ?? null); return; }
                if (file.size > 5 * 1024 * 1024) { event.currentTarget.value = ""; setBannerPreview(values.banner_url ?? null); setBannerError("Choose an image no larger than 5 MB."); return; }
                const url = URL.createObjectURL(file);
                previewObjectUrl.current = url;
                setBannerPreview(url);
                setRemoveBanner(false);
              }} type="file" />
            </FormField> : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">New banner uploads are disabled outside local development. Existing approved images remain protected by private Storage access.</p>}
            {bannerError && <p className="text-sm text-rose-700" role="alert">{bannerError}</p>}
            <FormField htmlFor="banner_alt_text" label="Image description" hint="Describe the meaningful content in the image for students using assistive technology.">
              <Input id="banner_alt_text" maxLength={200} minLength={5} name="banner_alt_text" onChange={(event) => setBannerAltText(event.target.value)} required={!removeBanner && (Boolean(values.banner_present) || bannerPreview !== null)} value={bannerAltText} />
            </FormField>
            {mediaUploadsEnabled && values.banner_present && <label className="flex items-start gap-2 text-sm text-slate-700"><input checked={removeBanner} name="remove_banner" onChange={(event) => { const checked = event.target.checked; setRemoveBanner(checked); if (!previewObjectUrl.current) setBannerPreview(checked ? null : values.banner_url ?? null); }} type="checkbox" value="1" /><span>Remove the current poster from this draft</span></label>}
          </div>
          <div className="relative min-h-32 overflow-hidden rounded-xl bg-slate-50">
            {bannerPreview && !removeBanner ? <Image alt={bannerAltText || "Opportunity poster preview"} className="object-contain" fill sizes="220px" src={bannerPreview} unoptimized /> : <p className="absolute inset-0 grid place-items-center px-4 text-center text-xs text-slate-500">Poster preview appears here</p>}
          </div>
        </div>
        <p className="mt-5 text-sm text-slate-600">These subjects and skills help organise discovery. Skills are suggestions and do not prove eligibility or competence.</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <details className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold text-brand-ink">Relevant interests ({interests.length})</summary><div className="mt-4 grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">{interests.map((item) => <label key={item.id} className="flex items-start gap-2 text-sm text-slate-700"><input className="mt-1" defaultChecked={values.interest_ids?.includes(item.id)} name="interest_ids" type="checkbox" value={item.id} />{item.name}</label>)}</div></details>
          <details className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold text-brand-ink">Suggested skills ({skills.length})</summary><div className="mt-4 grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">{skills.map((item) => <label key={item.id} className="flex items-start gap-2 text-sm text-slate-700"><input className="mt-1" defaultChecked={values.skill_ids?.includes(item.id)} name="skill_ids" type="checkbox" value={item.id} />{item.name}</label>)}</div></details>
        </div>
      </Card>}
      </div>

      <div hidden={activeStep !== steps.length - 1} ref={(element) => { stepPanels.current[5] = element; }}>
      <Card className="rounded-2xl p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Preview and submit</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Review the summary, then go back to correct any details. This preview uses your saved form values and does not publish the listing.</p>
        {reviewSummary ? <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {[["Opportunity", reviewSummary.title], ["Host", reviewSummary.host], ["Category", reviewSummary.category], ["Type", reviewSummary.type], ["Registration destination", reviewSummary.registrationHost], ["Registration deadline (IST)", reviewSummary.deadline], ["Participation", reviewSummary.participation], ["Eligibility", reviewSummary.eligibility]].map(([label, value]) => <div className="rounded-xl bg-slate-50 p-3" key={label}><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm text-brand-ink">{value}</dd></div>)}
        </dl> : <p className="mt-4 text-sm text-slate-600">Complete the previous steps to create a preview summary.</p>}
        <p className="mt-5 rounded-xl border border-brand-pale bg-brand-pale p-4 text-sm leading-6 text-brand-deep">New listings must pass independent review before students can discover them. Published edits stay live as-is until the revision is approved.</p>
        <p className="mt-3 text-xs leading-5 text-slate-500">Poster uploads are available only in local development and the isolated QA environment. The student-facing card and details preview is not yet included here. Do not submit personal or identity documents.</p>
      </Card>
      {revision && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">This published listing will remain unchanged while the revision is reviewed. The revised registration destination and details become visible only after approval.</div>}
      {state.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{state.error}</p>}
      {state.message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{state.message}</p>}
      <div className="flex flex-wrap gap-3">
        {!revision && <Button disabled={pending} name="intent" value="draft" type="submit">{pending ? "Saving…" : "Save draft"}</Button>}
        {canPublish && <Button disabled={pending} name="intent" value={revision ? "revision" : "publish"} type="submit">{pending ? "Submitting…" : revision ? "Submit revision for review" : "Submit for review"}</Button>}
        {!canPublish && !revision && <p className="self-center text-sm text-amber-800">Your organisation can save drafts. A current approval and publisher permission are required to submit a listing for review.</p>}
      </div>
      </div>
      <div className="flex justify-between gap-3">
        <Button disabled={activeStep === 0 || pending} onClick={() => setActiveStep((current) => Math.max(current - 1, 0))} type="button" variant="secondary">Back</Button>
        {activeStep < steps.length - 1 && <Button disabled={pending} onClick={continueStep} type="button">Continue</Button>}
      </div>
      <p className="text-xs leading-5 text-slate-500">Zevunio does not process registrations or payments. Students follow the official external link and make their own eligibility checks.</p>
    </form>
  );
}
