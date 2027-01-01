"use client";

import { useEffect, useMemo, useState } from "react";

type Option = { id: string; name: string; course_id?: string | null };
type Institution = { id: string; name: string; city: string | null; district: string | null; state: string | null };

const levels = [
  ["higher_secondary", "Higher secondary"], ["undergraduate", "Undergraduate"],
  ["postgraduate", "Postgraduate"], ["doctoral", "Doctoral"],
  ["professional", "Professional qualification"], ["vocational", "Vocational"],
  ["integrated", "Integrated"], ["other", "Other supported level"],
] as const;

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function yearLabel(level: string, year: number) {
  if (level === "higher_secondary") return year === 1 ? "Class 11" : "Class 12";
  const suffix = year % 100 >= 11 && year % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[year % 10] ?? "th";
  return `${year}${suffix} Year`;
}

export function EligibilityBuilder({
  levels: initialLevels = [],
  yearsByLevel: initialYearsByLevel = {},
  courseIds: initialCourseIds = [],
  branchIds: initialBranchIds = [],
  states: initialStates = [],
  institutions: initialInstitutions = [],
  courses,
  branches,
  indianStates,
}: {
  levels?: string[];
  yearsByLevel?: Record<string, number[]>;
  courseIds?: string[];
  branchIds?: string[];
  states?: string[];
  institutions?: Institution[];
  courses: Option[];
  branches: Option[];
  indianStates: string[];
}) {
  const [educationLevels, setEducationLevels] = useState(initialLevels);
  const [yearsByLevel, setYearsByLevel] = useState(initialYearsByLevel);
  const [courseIds, setCourseIds] = useState(initialCourseIds);
  const [branchIds, setBranchIds] = useState(initialBranchIds);
  const [states, setStates] = useState(initialStates);
  const [selectedInstitutions, setSelectedInstitutions] = useState(initialInstitutions);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Institution[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      void fetch(`/api/organiser/institutions?q=${encodeURIComponent(value)}`, { signal: controller.signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Institution search failed");
          const body: { results?: Institution[] } = await response.json();
          setResults(Array.isArray(body.results) ? body.results : []);
        })
        .catch((error: unknown) => {
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            setSearchError(true);
            setResults([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  const relevantBranches = useMemo(() => branches.filter((branch) => branch.course_id && courseIds.includes(branch.course_id)), [branches, courseIds]);
  const years = (level: string) => level === "higher_secondary" ? [1, 2] : Array.from({ length: 8 }, (_, index) => index + 1);
  const activeYearsByLevel = Object.fromEntries(educationLevels.map((level) => [level, yearsByLevel[level] ?? []]));
  const hasAnyYear = Object.values(activeYearsByLevel).some((items) => items.length > 0);
  const hasEveryLevelYear = educationLevels.length > 0 && educationLevels.every((level) => (yearsByLevel[level] ?? []).length > 0);
  const yearSelectionError = hasAnyYear && !hasEveryLevelYear;

  return (
    <div className="mt-5 space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-brand-ink">Institution restrictions <span className="font-normal text-slate-500">(optional)</span></legend>
        <p className="text-xs leading-5 text-slate-600">Search the trusted directory and select any number of institutions. Alternatives in this group use OR.</p>
        <label className="sr-only" htmlFor="eligibility-institution-search">Search institutions for eligibility</label>
        <input autoComplete="off" className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" id="eligibility-institution-search" onChange={(event) => { const value = event.target.value; setQuery(value); setLoading(value.trim().length >= 2); setSearchError(false); if (value.trim().length < 2) setResults([]); }} placeholder="Search institution name, city or state" value={query} />
        <p aria-live="polite" className="min-h-5 text-xs text-slate-500" role="status">{loading ? "Searching institutions…" : searchError ? "Institution search failed. Check your connection and try again." : query.trim().length >= 2 && results.length === 0 ? "No matching institutions. Try a shorter name or location." : ""}</p>
        {results.length > 0 && <ul aria-label="Institution search results" className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">{results.filter((item) => !selectedInstitutions.some((selected) => selected.id === item.id)).map((institution) => <li key={institution.id}><button className="min-h-11 w-full rounded-lg px-3 py-2 text-left hover:bg-brand-pale focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary" onClick={() => setSelectedInstitutions((current) => [...current, institution])} type="button"><span className="block text-sm font-semibold text-brand-ink">{institution.name}</span><span className="block text-xs text-slate-500">{[institution.city, institution.district, institution.state].filter(Boolean).join(", ") || "Location not listed"}</span></button></li>)}</ul>}
        {selectedInstitutions.length > 0 && <ul aria-label="Selected eligible institutions" className="flex flex-wrap gap-2">{selectedInstitutions.map((institution) => <li className="inline-flex items-center gap-2 rounded-full border border-brand-aqua bg-brand-pale px-3 py-1.5 text-xs text-brand-deep" key={institution.id}><span>{institution.name}</span><button aria-label={`Remove ${institution.name}`} className="font-bold" onClick={() => setSelectedInstitutions((current) => current.filter((item) => item.id !== institution.id))} type="button">×</button><input name="eligible_college_ids" type="hidden" value={institution.id} /></li>)}</ul>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-brand-ink">Education levels <span className="font-normal text-slate-500">(optional)</span></legend>
        <p className="text-xs text-slate-600">Select one or more levels. If you add year restrictions, choose at least one year for every selected level.</p>
        <div className="grid gap-2 sm:grid-cols-2">{levels.map(([value, label]) => <label className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm" key={value}><input checked={educationLevels.includes(value)} onChange={() => setEducationLevels((current) => toggle(current, value))} type="checkbox" value={value} />{label}</label>)}</div>
        {educationLevels.map((level) => <fieldset className="rounded-xl border border-slate-200 p-3" key={level}><legend className="px-1 text-xs font-semibold text-slate-700">{levels.find(([value]) => value === level)?.[1]} years (optional)</legend><div className="flex flex-wrap gap-2">{years(level).map((year) => <label className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-slate-50 px-3 text-xs" key={year}><input checked={(yearsByLevel[level] ?? []).includes(year)} onChange={() => setYearsByLevel((current) => ({ ...current, [level]: toggle((current[level] ?? []).map(String), String(year)).map(Number) }))} type="checkbox" />{yearLabel(level, year)}</label>)}</div></fieldset>)}
        {yearSelectionError && <p className="text-xs text-rose-700">Add year choices for each selected education level, or clear year selections to allow any year in the selected levels.</p>}
        {educationLevels.map((level) => <input key={level} name="eligible_education_levels" type="hidden" value={level} />)}
        {hasEveryLevelYear && educationLevels.flatMap((level) => (yearsByLevel[level] ?? []).map((year) => <input key={`${level}-${year}`} name="eligible_academic_year_pairs" type="hidden" value={`${level}:${year}`} />))}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-brand-ink">Courses or qualifications <span className="font-normal text-slate-500">(optional)</span></legend>
        <p className="text-xs text-slate-600">Multiple selected courses are alternatives. Branches below are narrowed to these courses.</p>
        <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">{courses.map((course) => <label className="flex min-h-9 items-center gap-2 text-xs text-slate-700" key={course.id}><input checked={courseIds.includes(course.id)} name="eligible_course_ids" onChange={() => { setCourseIds((current) => toggle(current, course.id)); setBranchIds((current) => current.filter((id) => branches.find((branch) => branch.id === id)?.course_id !== course.id)); }} type="checkbox" value={course.id} />{course.name}</label>)}</div>
      </fieldset>

      {courseIds.length > 0 && <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-brand-ink">Branches or specialisations <span className="font-normal text-slate-500">(optional)</span></legend>
        <p className="text-xs text-slate-600">Only directory specialisations linked to selected courses are shown. If none are selected, any branch for a selected course is allowed.</p>
        {relevantBranches.length > 0 ? <div className="grid max-h-52 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">{relevantBranches.map((branch) => <label className="flex min-h-9 items-center gap-2 text-xs text-slate-700" key={branch.id}><input checked={branchIds.includes(branch.id)} name="eligible_branch_ids" onChange={() => setBranchIds((current) => toggle(current, branch.id))} type="checkbox" value={branch.id} />{branch.name}</label>)}</div> : <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No catalogued specialisations are linked to the selected courses.</p>}
      </fieldset>}

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-brand-ink">Institution location restrictions <span className="font-normal text-slate-500">(optional)</span></legend>
        <p className="text-xs text-slate-600">Matches the verified institution’s location, not a student’s home address. Multiple states are alternatives.</p>
        <div className="grid max-h-48 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">{indianStates.map((state) => <label className="flex min-h-9 items-center gap-2 text-xs text-slate-700" key={state}><input checked={states.includes(state)} name="eligible_states" onChange={() => setStates((current) => toggle(current, state))} type="checkbox" value={state} />{state}</label>)}</div>
      </fieldset>
    </div>
  );
}
