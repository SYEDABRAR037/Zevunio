"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { submitOpportunityAction, type OpportunityFormState } from "./actions";
import { HostInstitutionPicker } from "./host-institution-picker";

type Option = { id: string; name: string; category_id?: string };
const initialState: OpportunityFormState = {};

export function OpportunitySubmissionForm({ categories, types, interests, skills }: { categories: Option[]; types: Option[]; interests: Option[]; skills: Option[] }) {
  const [state, action, pending] = useActionState(submitOpportunityAction, initialState);
  const [hostName, setHostName] = useState("");

  return (
    <form action={action} className="space-y-7">
      <section className="space-y-4" aria-labelledby="listing-heading">
        <div><h2 id="listing-heading" className="text-lg font-semibold text-brand-ink">Opportunity details</h2><p className="mt-1 text-sm text-slate-600">Share a public student opportunity you found. A Zevunio reviewer will check it before it appears.</p></div>
        <label className="block text-sm font-semibold text-brand-ink">Opportunity title <span className="text-rose-700" aria-hidden="true">*</span>
          <input name="title" required minLength={5} maxLength={240} autoComplete="off" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
        </label>
        <label className="block text-sm font-semibold text-brand-ink">Description <span className="text-rose-700" aria-hidden="true">*</span>
          <textarea name="description" required minLength={20} maxLength={30000} rows={7} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 font-normal leading-6 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Include the essential details students need to decide whether to learn more.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-brand-ink">Category <span className="text-rose-700" aria-hidden="true">*</span>
            <select required name="category_id" defaultValue="" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale"><option value="" disabled>Choose a category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <label className="block text-sm font-semibold text-brand-ink">Opportunity type <span className="text-rose-700" aria-hidden="true">*</span>
            <select required name="opportunity_type_id" defaultValue="" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale"><option value="" disabled>Choose a type</option>{categories.map((category) => <optgroup key={category.id} label={category.name}>{types.filter((item) => item.category_id === category.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>)}</select>
          </label>
        </div>
        <label className="block text-sm font-semibold text-brand-ink">Host, organisation or institution
          <input name="host_name" value={hostName} onChange={(event) => setHostName(event.target.value)} maxLength={200} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" placeholder="Who is hosting this opportunity?" />
        </label>
        <HostInstitutionPicker onSelect={(institution) => { if (institution) setHostName(institution.name); }} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-brand-ink">Official opportunity/source URL <span className="text-rose-700" aria-hidden="true">*</span>
            <input required type="url" name="source_url" maxLength={2048} inputMode="url" placeholder="https://…" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
          </label>
          <label className="block text-sm font-semibold text-brand-ink">External registration URL <span className="text-rose-700" aria-hidden="true">*</span>
            <input required type="url" name="registration_url" maxLength={2048} inputMode="url" placeholder="https://…" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
          </label>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="dates-heading">
        <div><h2 id="dates-heading" className="text-lg font-semibold text-brand-ink">Dates and location</h2><p className="mt-1 text-sm text-slate-600">Date and time fields are entered in India Standard Time and stored as UTC instants.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-brand-ink">Registration deadline <span className="text-rose-700" aria-hidden="true">*</span><input type="datetime-local" required name="registration_deadline" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Registration opens<input type="datetime-local" name="registration_opens_at" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Event starts<input type="datetime-local" name="starts_at" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Event ends<input type="datetime-local" name="ends_at" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Participation format <span className="text-rose-700" aria-hidden="true">*</span><select required name="participation_format" defaultValue="" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale"><option value="" disabled>Choose format</option><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label>
          <label className="block text-sm font-semibold text-brand-ink">State or union territory<input name="state" maxLength={100} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">District<input name="district" maxLength={120} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">City or town<input name="city" maxLength={100} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Venue<input name="venue" maxLength={200} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="participation-heading">
        <div><h2 id="participation-heading" className="text-lg font-semibold text-brand-ink">Participation and benefits</h2></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-semibold text-brand-ink">Participation type<select name="participation_mode" defaultValue="individual" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale"><option value="individual">Individual</option><option value="team">Team</option><option value="either">Individual or team</option></select></label>
          <label className="block text-sm font-semibold text-brand-ink">Minimum team size<input type="number" name="minimum_team_size" min={1} max={100} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Maximum team size<input type="number" name="maximum_team_size" min={1} max={100} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
          <label className="block text-sm font-semibold text-brand-ink">Registration fee (INR)<input type="number" name="registration_fee" min={0} max={100000000} step="0.01" defaultValue="0" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
        </div>
        <label className="block text-sm font-semibold text-brand-ink">Prize or benefits<input name="prize_information" maxLength={5000} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" /></label>
        <label className="block text-sm font-semibold text-brand-ink">Additional eligibility instructions
          <textarea name="eligibility_instructions" maxLength={500} rows={3} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Students must self-check these requirements. Zevunio does not use this text as a verified eligibility rule.</span>
        </label>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <fieldset className="rounded-xl border border-slate-200 p-4"><legend className="px-1 text-sm font-semibold text-brand-ink">Relevant interests (optional)</legend><div className="mt-2 max-h-48 space-y-2 overflow-auto">{interests.map((interest) => <label key={interest.id} className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" name="interest_ids" value={interest.id} className="mt-0.5 accent-brand-primary" />{interest.name}</label>)}</div></fieldset>
        <fieldset className="rounded-xl border border-slate-200 p-4"><legend className="px-1 text-sm font-semibold text-brand-ink">Relevant skills (optional)</legend><div className="mt-2 max-h-48 space-y-2 overflow-auto">{skills.map((skill) => <label key={skill.id} className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" name="skill_ids" value={skill.id} className="mt-0.5 accent-brand-primary" />{skill.name}</label>)}</div><p className="mt-2 text-xs text-slate-500">Suggested skills help sort the listing. They do not determine eligibility.</p></fieldset>
      </section>
      <label className="block text-sm font-semibold text-brand-ink">Event poster (optional)
        <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-brand-pale file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-primary-contrast" />
        <span className="mt-1 block text-xs font-normal text-slate-500">JPEG, PNG or WebP up to 5 MB. The image is decoded, stripped of metadata, converted to WebP and stored privately while the listing is reviewed.</span>
      </label>
      <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">Student-submitted listings always enter moderation. Zevunio will not confirm registration, process payments, or imply that the host has authorized your submission.</div>
      {state.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{state.error}</p>}
      <Button disabled={pending} size="large" type="submit">{pending ? "Submitting for review…" : "Submit for review"}</Button>
    </form>
  );
}
