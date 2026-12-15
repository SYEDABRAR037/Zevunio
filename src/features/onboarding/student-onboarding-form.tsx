"use client";

import { useRef, useState, useActionState } from "react";
import { ArrowLeft, ArrowRight, Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { IndianStateCombobox } from "@/features/onboarding/indian-state-combobox";
import { saveStudentOnboardingAction, saveStudentOnboardingDraftAction, type OnboardingActionState } from "@/features/onboarding/actions";
import { SearchableDirectoryCombobox, type DirectoryOption } from "@/features/onboarding/searchable-directory-combobox";
import type { Database } from "@/types/database.types";

type Interest = Pick<Database["public"]["Tables"]["interests"]["Row"], "id" | "name">;
type StateOption = Pick<Database["public"]["Tables"]["indian_states"]["Row"], "name" | "region_kind">;

type StudentOnboardingFormProps = {
  initialCollege: DirectoryOption | null;
  initialCourse: DirectoryOption | null;
  initialSpecialisation: DirectoryOption | null;
  initialCustomInstitutionName: string;
  initialCustomInstitutionType: string;
  initialCustomInstitutionState: string;
  initialCustomInstitutionCity: string;
  initialCustomInstitutionWebsite: string;
  initialCustomCourseName: string;
  initialCustomSpecialisationName: string;
  initialAcademicYear: number | null;
  initialEducationLevel: string;
  initialProgrammeDuration: number | null;
  initialGraduationYear: number | null;
  initialInterestIds: string[];
  initialName: string;
  interests: Interest[];
  states: StateOption[];
  currentYear: number;
};

function Feedback({ state }: { state: OnboardingActionState }) {
  if (state.error) return <p aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{state.error}</p>;
  if (state.message) return <p aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{state.message}</p>;
  return null;
}

function locationLabel(option: DirectoryOption | null) {
  if (!option) return "";
  return [option.city, option.district && option.district !== option.city ? option.district : null, option.state, option.source_location_label]
    .filter((part, index, list) => Boolean(part) && list.indexOf(part) === index)
    .join(", ");
}

function stageFor(level: string, year: number | null) {
  if (level === "higher_secondary") return year === 1 ? "class_11" : year === 2 ? "class_12" : "";
  return year !== null && year >= 1 && year <= 4 ? `year_${year}` : "";
}

function estimateCompletionYear(currentYear: number, stage: string, duration: number | null) {
  const stageNumber = stage === "class_11" ? 1 : stage === "class_12" ? 2 : Number(stage.replace("year_", ""));
  const defaultDuration = stage === "class_11" || stage === "class_12" ? 2 : 4;
  const courseLength = duration ?? defaultDuration;
  return currentYear + Math.max(0, courseLength - (Number.isFinite(stageNumber) && stageNumber > 0 ? stageNumber : 1));
}

function SelectClassName() {
  return "min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink outline-none focus:border-brand-primary focus:ring-4 focus:ring-violet-100";
}

export function StudentOnboardingForm(props: StudentOnboardingFormProps) {
  const [state, formAction, pending] = useActionState(saveStudentOnboardingAction, {});
  const [step, setStep] = useState(1);
  const [college, setCollege] = useState<DirectoryOption | null>(props.initialCollege);
  const [customInstitution, setCustomInstitution] = useState(!props.initialCollege && Boolean(props.initialCustomInstitutionName));
  const [customInstitutionName, setCustomInstitutionName] = useState(props.initialCustomInstitutionName);
  const [customInstitutionType, setCustomInstitutionType] = useState(props.initialCustomInstitutionType);
  const [customInstitutionState, setCustomInstitutionState] = useState(props.initialCustomInstitutionState);
  const [customInstitutionCity, setCustomInstitutionCity] = useState(props.initialCustomInstitutionCity);
  const [customInstitutionWebsite, setCustomInstitutionWebsite] = useState(props.initialCustomInstitutionWebsite);
  const [stage, setStage] = useState(() => stageFor(props.initialEducationLevel, props.initialAcademicYear));
  const [legacyAcademicYear, setLegacyAcademicYear] = useState(() =>
    props.initialEducationLevel !== "higher_secondary" && props.initialAcademicYear !== null && props.initialAcademicYear > 4
      ? String(props.initialAcademicYear)
      : "",
  );
  const [course, setCourse] = useState<DirectoryOption | null>(props.initialCourse);
  const [specialisation, setSpecialisation] = useState<DirectoryOption | null>(props.initialSpecialisation);
  const [courseName, setCourseName] = useState(props.initialCustomCourseName);
  const [specialisationName, setSpecialisationName] = useState(props.initialCustomSpecialisationName);
  const [duration, setDuration] = useState(props.initialProgrammeDuration?.toString() ?? props.initialCourse?.typical_duration_years?.toString() ?? "");
  const [graduationYear, setGraduationYear] = useState(props.initialGraduationYear?.toString() ?? "");
  const [selectedInterests, setSelectedInterests] = useState(() => new Set(props.initialInterestIds));
  const [stepError, setStepError] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const institutionInputRef = useRef<HTMLInputElement | null>(null);

  const isHigherSecondary = stage === "class_11" || stage === "class_12";
  const isStreamOther = course?.code === "stream-other";
  const isCourseOther = course?.code === "other-course";
  const isSpecialisationOther = specialisation?.name.trim().toLocaleLowerCase("en-IN") === "other";
  const requiresSpecialisation = Boolean(course?.requires_specialisation) && !isHigherSecondary;
  const courseSearchEndpoint = `/api/onboarding/courses?streams=${isHigherSecondary ? "1" : "0"}`;
  const specialisationEndpoint = `/api/onboarding/specialisations?courseId=${encodeURIComponent(course?.id ?? "")}`;
  const stageValue = isHigherSecondary ? (stage === "class_11" ? "1" : stage === "class_12" ? "2" : "") : stage.startsWith("year_") ? stage.slice(5) : legacyAcademicYear;
  const selectedCollegeId = customInstitution ? "" : college?.id ?? "";
  const durationMinimum = course?.minimum_duration_years ?? 1;
  const durationMaximum = course?.maximum_duration_years ?? 8;
  const durationChoices = Array.from({ length: durationMaximum - durationMinimum + 1 }, (_, index) => durationMinimum + index);

  function focusFirst(id: string) {
    document.getElementById(id)?.focus();
  }

  async function saveDraft() {
    if (!formRef.current) return false;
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
      if (fullName.length < 2 || fullName.length > 100) {
        setStepError("Enter your full name using 2 to 100 characters.");
        focusFirst("display_name");
        return;
      }
      if (!college && !customInstitution) {
        setStepError("Choose an institution from the directory or select Other — Add my institution.");
        institutionInputRef.current?.focus();
        return;
      }
      if (customInstitution) {
        if (customInstitutionName.trim().length < 3 || customInstitutionName.trim().length > 200) {
          setStepError("Enter an institution name using 3 to 200 characters."); focusFirst("custom_institution_name"); return;
        }
        if (!customInstitutionType) { setStepError("Choose the institution type."); focusFirst("custom_institution_type"); return; }
        if (!customInstitutionState) { setStepError("Choose a state or union territory from the list."); focusFirst("custom_institution_state_search"); return; }
        if (customInstitutionCity.trim().length < 2) { setStepError("Enter a city or town."); focusFirst("custom_institution_city"); return; }
        if (customInstitutionWebsite && !/^https:\/\//i.test(customInstitutionWebsite)) { setStepError("Use an HTTPS address for the optional website."); focusFirst("custom_institution_website"); return; }
      }
      if (!stage && (!course || isHigherSecondary || durationMaximum <= 4)) { setStepError("Choose your current class or academic year."); focusFirst("academic_year"); return; }
      if (!course) { setStepError(isHigherSecondary ? "Choose your stream." : "Choose your course or degree."); focusFirst("course_search"); return; }
      if ((isStreamOther || isCourseOther) && courseName.trim().length < 2) { setStepError(isHigherSecondary ? "Enter your stream." : "Enter your course or degree."); focusFirst("custom_course_name"); return; }
      if (requiresSpecialisation && !specialisation) { setStepError("Choose a branch or specialisation for this course."); focusFirst("specialisation_search"); return; }
      if (isSpecialisationOther && specialisationName.trim().length < 2) { setStepError("Enter your branch or specialisation."); focusFirst("custom_specialisation_name"); return; }
      if (!isHigherSecondary && durationMaximum <= 4 && !stageValue) { setStepError("Choose your current academic year."); focusFirst("academic_year"); return; }
      const completionYear = Number(graduationYear);
      if (!Number.isInteger(completionYear) || completionYear < props.currentYear || completionYear > props.currentYear + 8) {
        setStepError("Choose an expected completion year from the current year through the next eight years."); focusFirst("graduation_year"); return;
      }
      const saved = await saveDraft();
      if (saved) setStep(2);
      return;
    }

    if (step === 2) {
      if (selectedInterests.size === 0) { setStepError("Choose at least one interest to continue."); return; }
      const saved = await saveDraft();
      if (saved) setStep(3);
      return;
    }
  }

  function changeStage(nextStage: string) {
    const oldHighSchool = stage === "class_11" || stage === "class_12";
    const nextHighSchool = nextStage === "class_11" || nextStage === "class_12";
    setStage(nextStage);
    setLegacyAcademicYear("");
    if (oldHighSchool !== nextHighSchool) {
      setCourse(null); setSpecialisation(null); setCourseName(""); setSpecialisationName(""); setDuration("");
    }
    const nextDuration = oldHighSchool !== nextHighSchool ? null : Number(duration) || course?.typical_duration_years || null;
    setGraduationYear(String(estimateCompletionYear(props.currentYear, nextStage, nextDuration)));
    setDraftMessage("");
  }

  function changeCourse(option: DirectoryOption | null) {
    setCourse(option);
    setSpecialisation(null);
    setCourseName("");
    setSpecialisationName("");
    const nextDuration = option?.typical_duration_years ?? null;
    setDuration(nextDuration?.toString() ?? "");
    if ((option?.maximum_duration_years ?? 0) <= 4) setLegacyAcademicYear("");
    setGraduationYear(String(estimateCompletionYear(props.currentYear, stage, nextDuration)));
    setStepError("");
    setDraftMessage("");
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
          return <li aria-current={active ? "step" : undefined} className={`rounded-xl px-2 py-3 text-center text-xs font-semibold sm:px-3 sm:text-sm ${active ? "bg-brand-ink text-white" : complete ? "bg-violet-100 text-violet-900" : "bg-white text-slate-500"}`} key={label}><span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-white/15 align-middle">{complete ? <Check aria-hidden="true" className="size-3.5" /> : number}</span>{label}</li>;
        })}
      </ol>

      <fieldset data-step="1" hidden={step !== 1} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">Tell us what you’re studying</legend>
        <FormField htmlFor="display_name" label="Full name (required)" hint="Use the name shown on your student ID. These details stay unverified until a reviewer checks them.">
          <Input autoComplete="name" defaultValue={props.initialName} id="display_name" maxLength={100} minLength={2} name="display_name" required />
        </FormField>

        <FormField htmlFor="college_search" label={isHigherSecondary ? "School or junior college (required)" : "College or institution (required)"} hint="Search by institution name, abbreviation, city, district or state. Directory inclusion does not verify your identity.">
          <SearchableDirectoryCombobox
            endpoint="/api/onboarding/colleges"
            id="college_search"
            label="Search schools, colleges and institutions"
            onInputRef={(element) => { institutionInputRef.current = element; }}
            onOtherSelect={(searchText) => {
              setCollege(null);
              setCustomInstitution(true);
              if (searchText.length >= 3) setCustomInstitutionName(searchText.slice(0, 200));
              setStepError("");
            }}
            onQueryChange={() => { setCollege(null); setCustomInstitution(false); }}
            onSelect={(option) => {
              setCollege(option);
              setCustomInstitution(false);
              setCustomInstitutionName(""); setCustomInstitutionType(""); setCustomInstitutionState(""); setCustomInstitutionCity(""); setCustomInstitutionWebsite("");
              setCourse(null); setSpecialisation(null); setDraftMessage(""); setStepError("");
            }}
            otherOptionLabel="Other — Add my institution"
            placeholder="Search institutions across India"
            selected={college}
          />
          <input name="college_id" type="hidden" value={selectedCollegeId} />
          {college && <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-600" role="status"><MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand-primary" /><span>Selected: <strong className="text-brand-ink">{college.name}</strong>{locationLabel(college) ? ` · ${locationLabel(college)}` : ""}{college.provenance_status === "supplementary_unverified" ? " · supplementary reference, please confirm during verification" : ""}</span></p>}
          {customInstitution && <Card className="mt-3 rounded-2xl border-violet-100 bg-violet-50/50 p-4 sm:p-5">
            <p className="mb-4 text-sm leading-6 text-slate-700">These details are saved only on your unverified profile. They will not be added to the shared directory automatically. A reviewer will check them with your student ID.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField htmlFor="custom_institution_name" label="Institution name (required)"><Input autoComplete="organization" id="custom_institution_name" maxLength={200} minLength={3} onChange={(event) => setCustomInstitutionName(event.target.value)} required value={customInstitutionName} /></FormField>
              <FormField htmlFor="custom_institution_type" label="Institution type (required)">
                <select className={SelectClassName()} id="custom_institution_type" onChange={(event) => setCustomInstitutionType(event.target.value)} required value={customInstitutionType}>
                  <option value="">Choose a type</option><option value="school">School</option><option value="junior_college">Junior College</option><option value="college">College</option><option value="university">University</option><option value="institute">Institute</option><option value="other">Other</option>
                </select>
              </FormField>
              <FormField htmlFor="custom_institution_state_search" label="State or union territory (required)">
                <IndianStateCombobox options={props.states} value={customInstitutionState} onChange={setCustomInstitutionState} />
              </FormField>
              <FormField htmlFor="custom_institution_city" label="City or town (required)"><Input autoComplete="address-level2" id="custom_institution_city" maxLength={100} minLength={2} onChange={(event) => setCustomInstitutionCity(event.target.value)} required value={customInstitutionCity} /></FormField>
              <FormField htmlFor="custom_institution_website" label="Official website (optional)" hint="Only include an HTTPS website if you know it."><Input autoComplete="url" id="custom_institution_website" onChange={(event) => setCustomInstitutionWebsite(event.target.value)} placeholder="https://institution.edu.in" type="url" value={customInstitutionWebsite} /></FormField>
              <div className="sm:col-span-2"><button className="min-h-10 text-sm font-semibold text-brand-primary underline-offset-4 hover:underline" onClick={() => { setCustomInstitution(false); setCollege(null); setStepError(""); }} type="button">Back to institution search</button></div>
            </div>
          </Card>}
          <input name="custom_institution_name" type="hidden" value={customInstitution ? customInstitutionName : ""} />
          <input name="custom_institution_type" type="hidden" value={customInstitution ? customInstitutionType : ""} />
          <input name="custom_institution_state" type="hidden" value={customInstitution ? customInstitutionState : ""} />
          <input name="custom_institution_city" type="hidden" value={customInstitution ? customInstitutionCity : ""} />
          <input name="custom_institution_website" type="hidden" value={customInstitution ? customInstitutionWebsite : ""} />
        </FormField>

        <FormField htmlFor="academic_year" label="Current class or academic year (required)" hint="The six standard choices are shown. For longer courses, leave the year blank if you are beyond fourth year rather than choosing an incorrect year.">
          <select className={SelectClassName()} id="academic_year" onChange={(event) => changeStage(event.target.value)} required={durationMaximum <= 4 || isHigherSecondary} value={stage}>
            <option value="">Choose your current class or year</option>
            <option value="class_11">Class 11</option><option value="class_12">Class 12</option>
            <option value="year_1">1st Year</option><option value="year_2">2nd Year</option><option value="year_3">3rd Year</option><option value="year_4">4th Year</option>
          </select>
        </FormField>
        <input name="academic_year" type="hidden" value={stageValue} />

        <FormField htmlFor="course_search" label={isHigherSecondary ? "Stream (required)" : "Course or degree (required)"} hint={isHigherSecondary ? "Choose the stream that best matches your studies. This selection does not establish your age." : "General options are for reference. They do not claim the selected institution offers a course."}>
          <SearchableDirectoryCombobox
            endpoint={courseSearchEndpoint}
            id="course_search"
            label={isHigherSecondary ? "Search higher-secondary streams" : "Search academic courses and degrees"}
            minimumQueryLength={1}
            onSelect={changeCourse}
            placeholder={isHigherSecondary ? "Search Science, Commerce, Arts and streams" : "Search courses, degrees or qualifications"}
            selected={course}
          />
          <input name="course_id" type="hidden" value={course?.id ?? ""} />
          {course && <p className="mt-2 text-xs leading-5 text-slate-600">{course.course_kind === "professional" ? "Professional qualification directory." : "General course directory. Confirm programme availability with your institution."}</p>}
          {(isCourseOther || isStreamOther) && <FormField htmlFor="custom_course_name" label={isHigherSecondary ? "Your stream (required)" : "Course or degree name (required)"}><Input autoComplete="off" id="custom_course_name" maxLength={160} minLength={2} onChange={(event) => setCourseName(event.target.value)} required value={courseName} /></FormField>}
        </FormField>

        {requiresSpecialisation && <FormField htmlFor="specialisation_search" label="Branch or specialisation (required)" hint="Options depend on the selected course. General reference options do not claim institution-specific availability.">
          <SearchableDirectoryCombobox
            disabled={!course}
            endpoint={specialisationEndpoint}
            id="specialisation_search"
            label="Search branches and specialisations"
            minimumQueryLength={1}
            onSelect={(option) => { setSpecialisation(option); setSpecialisationName(""); setStepError(""); }}
            placeholder={course ? "Search specialisations" : "Choose a course first"}
            selected={specialisation}
          />
          <input name="branch_id" type="hidden" value={specialisation?.id ?? ""} />
          {isSpecialisationOther && <FormField htmlFor="custom_specialisation_name" label="Branch or specialisation (required)"><Input autoComplete="off" id="custom_specialisation_name" maxLength={160} minLength={2} onChange={(event) => setSpecialisationName(event.target.value)} required value={specialisationName} /></FormField>}
        </FormField>}
        {!requiresSpecialisation && <input name="branch_id" type="hidden" value="" />}
        <input name="custom_course_name" type="hidden" value={(isCourseOther || isStreamOther) ? courseName : ""} />
        <input name="custom_specialisation_name" type="hidden" value={isSpecialisationOther ? specialisationName : ""} />

        {!isHigherSecondary && course?.minimum_duration_years && course.maximum_duration_years && <FormField htmlFor="programme_duration_years" label="Programme duration (required)" hint="A suggested duration is provided from the general course directory. Adjust it to match your programme.">
          <select className={SelectClassName()} id="programme_duration_years" onChange={(event) => {
            const next = event.target.value;
            setDuration(next);
            setGraduationYear(String(estimateCompletionYear(props.currentYear, stage, Number(next) || null)));
          }} required value={duration}>
            <option value="">Choose duration</option>{durationChoices.map((years) => <option key={years} value={years}>{years} {years === 1 ? "year" : "years"}{years === course.typical_duration_years ? " · typical" : ""}</option>)}
          </select>
        </FormField>}
        <input name="programme_duration_years" type="hidden" value={duration} />
        {durationMaximum > 4 && !isHigherSecondary && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">The current year picker stops at 4th Year. If you are in a later year of a longer programme, leave the year blank rather than choosing an incorrect year. Existing saved academic years through Year 8 are preserved when you continue without changing that value.</p>}
        {legacyAcademicYear && !stage && <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-900">Your saved academic record says {legacyAcademicYear}{legacyAcademicYear === "1" ? "st" : legacyAcademicYear === "2" ? "nd" : legacyAcademicYear === "3" ? "rd" : "th"} Year. This value is being preserved because the current picker ends at 4th Year.</p>}

        <FormField htmlFor="graduation_year" label={isHigherSecondary ? "Expected completion year (required)" : "Expected graduation year (required)"} hint="Suggested from the general programme duration. You can edit this year.">
          <Input id="graduation_year" inputMode="numeric" max={props.currentYear + 8} min={props.currentYear} name="graduation_year" onChange={(event) => setGraduationYear(event.target.value)} required type="number" value={graduationYear} />
        </FormField>
      </fieldset>

      <fieldset data-step="2" hidden={step !== 2} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">Choose what you want to explore</legend>
        <p className="text-sm leading-6 text-slate-600">Pick at least one interest. You can change these later.</p>
        <ul className="grid gap-3 sm:grid-cols-2">{props.interests.map((interest) => {
          const checked = selectedInterests.has(interest.id);
          return <li key={interest.id}><label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium transition ${checked ? "border-violet-300 bg-violet-50 text-brand-ink" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}><input checked={checked} className="size-4 accent-brand-primary" name="interest_ids" onChange={() => toggleInterest(interest.id)} type="checkbox" value={interest.id} />{interest.name}</label></li>;
        })}</ul>
        {props.interests.length === 0 && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">No interests are available yet. Ask an administrator to add the initial options.</p>}
      </fieldset>

      <fieldset data-step="3" hidden={step !== 3} className="space-y-5 border-0 p-0">
        <legend className="text-lg font-semibold text-brand-ink">A note about this local pilot</legend>
        <Card className="rounded-2xl border-violet-100 bg-violet-50/60 p-5"><p className="text-sm font-semibold text-brand-ink">Provisional adult-only pilot</p><p className="mt-2 text-sm leading-6 text-slate-600">This local pilot is restricted to people aged 18 or older while the under-18 policy is reviewed. Class or academic year is not used as age proof. Zevunio stores this acknowledgement and its policy version, not your date of birth.</p></Card>
        <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700"><input className="mt-1 size-4 accent-brand-primary" name="adult_pilot_attested" required type="checkbox" /><span>I confirm that I am 18 or older and understand that this is a provisional pilot requirement. <span aria-label="required">(required)</span></span></label>
      </fieldset>

      {stepError && <p className="text-sm text-rose-700" role="alert">{stepError}</p>}
      {draftMessage && <p className="text-sm text-emerald-800" role="status">{draftMessage}</p>}
      <Feedback state={state} />

      <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
        <Button className={step === 1 ? "invisible" : ""} disabled={pending || savingDraft || step === 1} onClick={() => { setStep((current) => Math.max(1, current - 1)); setStepError(""); }} type="button" variant="secondary"><ArrowLeft aria-hidden="true" className="size-4" />Back</Button>
        {step < 3 ? <Button className="sm:ml-auto" disabled={pending || savingDraft} onClick={() => void advance()} type="button">{savingDraft ? "Saving progress…" : "Continue"}{!savingDraft && <ArrowRight aria-hidden="true" className="size-4" />}</Button> : <Button className="sm:ml-auto" disabled={pending || savingDraft} type="submit">{pending ? "Saving profile…" : "Save profile"}</Button>}
      </div>
      <p className="text-center text-xs leading-5 text-slate-500">Your academic details stay separate from reviewer-approved verification details.</p>
    </form>
  );
}
