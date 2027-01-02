"use client";

import { useActionState } from "react";
import { reportOpportunityAction, type OpportunityFormState } from "./actions";

const initialState: OpportunityFormState = {};

export function ReportOpportunityForm({ opportunityId }: { opportunityId: string }) {
  const [state, action, pending] = useActionState(reportOpportunityAction, initialState);
  return (
    <form action={action} className="space-y-3 border-t border-slate-200 pt-5">
      <input type="hidden" name="opportunity_id" value={opportunityId} />
      <label className="block text-sm font-semibold text-brand-ink">What should our reviewers check?
        <select required name="reason_code" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale">
          <option value="">Choose a reason</option>
          <option value="fake_opportunity">Fake opportunity</option><option value="fraudulent_event">Suspected fraudulent event</option>
          <option value="suspicious_payment_request">Suspicious payment request</option><option value="misleading_registration_fees">Misleading registration fees</option>
          <option value="incorrect_information">Incorrect information</option><option value="broken_registration_link">Broken registration link</option>
          <option value="incorrect_eligibility">Incorrect eligibility</option><option value="expired_opportunity">Expired opportunity</option>
          <option value="duplicate_listing">Duplicate listing</option><option value="impersonation">Impersonation</option>
          <option value="inappropriate_content">Inappropriate content</option><option value="other">Other concern</option>
        </select>
      </label>
      <label className="block text-sm font-semibold text-brand-ink">More detail (optional)
        <textarea name="description" maxLength={2000} rows={3} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" />
      </label>
      {state.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-emerald-800">{state.message}</p>}
      <button disabled={pending} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60" type="submit">{pending ? "Sending…" : "Send report"}</button>
    </form>
  );
}
