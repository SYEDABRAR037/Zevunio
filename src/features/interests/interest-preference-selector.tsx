"use client";

import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type InterestCategoryOption = { id: string; name: string; sortOrder: number };
export type InterestOption = { id: string; name: string; categoryId: string; sortOrder: number };
export type OpportunityTypeOption = { id: string; name: string; categoryId: string; categoryName: string; sortOrder: number };
export type InterestPreferenceValue = {
  interestIds: string[];
  customInterests: string[];
  exploreEverything: boolean;
  opportunityTypeIds: string[];
};
type Props = {
  categories: InterestCategoryOption[];
  interests: InterestOption[];
  opportunityTypes: OpportunityTypeOption[];
  value: InterestPreferenceValue;
  onChange: (value: InterestPreferenceValue) => void;
  fieldNames?: Partial<Record<"interestIds" | "customInterests" | "exploreEverything" | "opportunityTypeIds", string>>;
  maxInterests?: number;
  error?: string;
};

export function InterestPreferenceSelector({
  categories,
  interests,
  opportunityTypes,
  value,
  onChange,
  fieldNames = {},
  maxInterests = 20,
  error = "",
}: Props) {
  const [query, setQuery] = useState("");
  const [customInput, setCustomInput] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("en-IN");
  const selectedCount = value.interestIds.length + value.customInterests.length;
  const visibleCategories = useMemo(() => categories.map((category) => ({
    ...category,
    interests: interests.filter((interest) => interest.categoryId === category.id
      && (!normalizedQuery || interest.name.toLocaleLowerCase("en-IN").includes(normalizedQuery))),
  })).filter((category) => category.interests.length > 0), [categories, interests, normalizedQuery]);
  const typeGroups = useMemo(() => {
    const groups = new Map<string, { name: string; items: OpportunityTypeOption[] }>();
    for (const type of opportunityTypes) {
      const group = groups.get(type.categoryId) ?? { name: type.categoryName, items: [] };
      group.items.push(type);
      groups.set(type.categoryId, group);
    }
    return [...groups.entries()].map(([id, group]) => ({ id, ...group }));
  }, [opportunityTypes]);

  function toggleInterest(id: string) {
    const selected = value.interestIds.includes(id);
    if (!selected && selectedCount >= maxInterests) return;
    onChange({ ...value, interestIds: selected ? value.interestIds.filter((item) => item !== id) : [...value.interestIds, id] });
  }

  function addCustomInterest() {
    const name = customInput.trim().replace(/\s+/g, " ");
    const duplicateCatalog = interests.some((interest) => interest.name.toLocaleLowerCase("en-IN") === name.toLocaleLowerCase("en-IN"));
    const duplicateCustom = value.customInterests.some((interest) => interest.toLocaleLowerCase("en-IN") === name.toLocaleLowerCase("en-IN"));
    if (name.length < 2 || name.length > 80 || selectedCount >= maxInterests || duplicateCatalog || duplicateCustom) return;
    onChange({ ...value, customInterests: [...value.customInterests, name] });
    setCustomInput("");
  }

  function toggleOpportunityType(id: string) {
    const selected = value.opportunityTypeIds.includes(id);
    onChange({ ...value, opportunityTypeIds: selected ? value.opportunityTypeIds.filter((item) => item !== id) : [...value.opportunityTypeIds, id] });
  }

  const names = {
    interestIds: fieldNames.interestIds ?? "interest_ids",
    customInterests: fieldNames.customInterests ?? "custom_interests",
    exploreEverything: fieldNames.exploreEverything ?? "explore_everything",
    opportunityTypeIds: fieldNames.opportunityTypeIds ?? "opportunity_type_ids",
  };

  return (
    <div className="grid gap-8" aria-describedby={error ? "interest-preference-error" : undefined}>
      <section aria-labelledby="student-interests-heading" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="student-interests-heading" className="text-lg font-semibold text-brand-ink">What interests you?</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">Choose up to {maxInterests} areas. Interests are separate from skills.</p>
          </div>
          <p className="text-sm font-medium text-slate-600" aria-live="polite">{selectedCount} of {maxInterests} selected</p>
        </div>

        <label className="relative block">
          <span className="sr-only">Search interests</span>
          <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search technology, arts, sports and more" className="pl-10" />
        </label>

        {value.interestIds.length > 0 || value.customInterests.length > 0 || value.exploreEverything ? (
          <div className="flex flex-wrap gap-2" aria-label="Selected interests">
            {value.interestIds.map((id) => {
              const item = interests.find((interest) => interest.id === id);
              return item ? <button aria-label={`Remove ${item.name}`} aria-pressed="true" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand-pale px-3 py-1.5 text-sm font-medium text-brand-deep" key={id} onClick={() => toggleInterest(id)} type="button">{item.name}<X aria-hidden="true" className="size-3.5" /></button> : null;
            })}
            {value.customInterests.map((name) => <button aria-label={`Remove custom interest ${name}`} aria-pressed="true" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-medium text-emerald-950" key={name} onClick={() => onChange({ ...value, customInterests: value.customInterests.filter((item) => item !== name) })} type="button">{name}<X aria-hidden="true" className="size-3.5" /></button>)}
            {value.exploreEverything && <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand-pale px-3 py-1.5 text-sm font-medium text-brand-deep"><Check aria-hidden="true" className="size-3.5" />Explore Everything</span>}
          </div>
        ) : null}

        <div className="grid gap-2">
          {visibleCategories.map((category) => {
            const selectedInCategory = category.interests.filter((interest) => value.interestIds.includes(interest.id)).length;
            return <details className="group rounded-2xl border border-slate-200 bg-white" key={category.id} open={Boolean(normalizedQuery)}>
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-brand-ink marker:hidden focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-pale">
                <span>{category.name}</span><span className="text-xs font-medium text-slate-500">{selectedInCategory ? `${selectedInCategory} selected` : `${category.interests.length} options`}</span>
              </summary>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">
                {category.interests.map((interest) => {
                  const selected = value.interestIds.includes(interest.id);
                  return <button aria-pressed={selected} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-pale ${selected ? "border-brand-aqua bg-brand-pale text-brand-deep" : "border-slate-200 bg-white text-slate-700 hover:border-brand-aqua hover:bg-brand-pale/50"}`} disabled={!selected && selectedCount >= maxInterests} key={interest.id} onClick={() => toggleInterest(interest.id)} type="button">{selected && <Check aria-hidden="true" className="size-4" />}{interest.name}</button>;
                })}
              </div>
            </details>;
          })}
          {!visibleCategories.length && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">No catalog interests match that search. You can add it below.</p>}
        </div>

        <div className="rounded-2xl border border-dashed border-slate-300 p-4">
          <label className="text-sm font-semibold text-brand-ink" htmlFor="custom-interest-entry">Other interest · Add one not listed</label>
          <p className="mt-1 text-xs leading-5 text-slate-500">Custom interests stay private to your profile and are not added to Zevunio’s shared catalog.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input id="custom-interest-entry" maxLength={80} value={customInput} onChange={(event) => setCustomInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomInterest(); } }} placeholder="Enter another interest" />
            <Button disabled={customInput.trim().length < 2 || selectedCount >= maxInterests} onClick={addCustomInterest} type="button" variant="secondary">Add interest</Button>
          </div>
        </div>

        <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-brand-aqua bg-brand-pale/70 p-4 text-sm text-brand-deep">
          <input checked={value.exploreEverything} className="mt-0.5 size-4 accent-brand-primary" onChange={(event) => onChange({ ...value, exploreEverything: event.target.checked })} type="checkbox" />
          <span><span className="block font-semibold">Explore Everything</span><span className="mt-1 block text-xs leading-5 text-brand-deep">Show me opportunities across subjects. Eligibility checks still apply to every opportunity.</span></span>
        </label>
        {error && <p className="text-sm text-rose-700" id="interest-preference-error" role="alert">{error}</p>}
        <Button className="justify-self-start" onClick={() => { onChange({ interestIds: [], customInterests: [], exploreEverything: false, opportunityTypeIds: [] }); setQuery(""); }} type="button" variant="quiet">Clear all</Button>
      </section>

      <section aria-labelledby="opportunity-preferences-heading" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 id="opportunity-preferences-heading" className="text-lg font-semibold text-brand-ink">What opportunities are you looking for?</h3><p className="mt-1 text-sm leading-6 text-slate-600">Choose types you prefer, or leave them clear to include all types.</p></div>
          <p className="text-sm font-medium text-slate-600" aria-live="polite">{value.opportunityTypeIds.length ? `${value.opportunityTypeIds.length} selected` : "0 selected · All types"}</p>
        </div>
        <div className="grid gap-2">
          {typeGroups.map((group) => <details className="group rounded-2xl border border-slate-200 bg-white" key={group.id}>
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-brand-ink marker:hidden focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-pale"><span>{group.name}</span><span className="text-xs font-medium text-slate-500">{group.items.filter((item) => value.opportunityTypeIds.includes(item.id)).length || `${group.items.length} options`}</span></summary>
            <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">{group.items.map((type) => {
              const selected = value.opportunityTypeIds.includes(type.id);
              return <button aria-pressed={selected} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-pale ${selected ? "border-brand-aqua bg-brand-pale text-brand-deep" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`} key={type.id} onClick={() => toggleOpportunityType(type.id)} type="button">{selected && <Check aria-hidden="true" className="size-4" />}{type.name}</button>;
            })}</div>
          </details>)}
        </div>
        {value.opportunityTypeIds.length > 0 && <Button className="justify-self-start" onClick={() => onChange({ ...value, opportunityTypeIds: [] })} type="button" variant="quiet">Use all opportunity types</Button>}
      </section>

      {value.interestIds.map((id) => <input key={`interest-${id}`} name={names.interestIds} type="hidden" value={id} />)}
      {value.customInterests.map((interest) => <input key={`custom-${interest}`} name={names.customInterests} type="hidden" value={interest} />)}
      {value.opportunityTypeIds.map((id) => <input key={`type-${id}`} name={names.opportunityTypeIds} type="hidden" value={id} />)}
      <input name={names.exploreEverything} type="hidden" value={value.exploreEverything ? "true" : "false"} />
    </div>
  );
}
