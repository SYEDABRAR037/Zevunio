import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { submitRestrictionAppealAction } from "@/features/moderation/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account access | Zevunio" };

export default async function RestrictedAccountPage({ searchParams }: { searchParams: Promise<{ error?: string; appealed?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireAuthenticatedUser("/account/restricted");
  const { data: restrictions, error } = await supabase.rpc("my_active_restrictions");
  if (error) return <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Restriction information is temporarily unavailable. Reload to retry.</p>;
  if (!restrictions?.length) redirect("/dashboard");

  return <div className="mx-auto max-w-2xl rounded-3xl border border-amber-200 bg-white p-6 shadow-sm sm:p-9">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">Account information</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Some platform access is restricted</h1>
    <p className="mt-3 text-sm leading-6 text-slate-600">This enforcement state is separate from student affiliation verification. You can review the reason below and request reconsideration.</p>
    {params.appealed && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Your appeal was submitted for review.</p>}
    {params.error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">An active appeal could not be submitted. Check whether one is already under review.</p>}
    <ul className="mt-6 space-y-4">
      {restrictions.map((restriction) => <li key={restriction.id} className="rounded-2xl bg-amber-50 p-4">
        <p className="font-semibold capitalize text-amber-950">{restriction.scope.replaceAll("_", " ")}</p>
        {restriction.organisation_id && <p className="mt-1 text-xs text-amber-900">Applies to an organisation you administer.</p>}
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-amber-950">{restriction.public_reason}</p>
        <p className="mt-2 text-xs text-amber-900">Applied {new Date(restriction.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} IST{restriction.expires_at ? ` · expires ${new Date(restriction.expires_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} IST` : " · no expiry is scheduled"}</p>
        <form action={submitRestrictionAppealAction} className="mt-4">
          <input type="hidden" name="restriction_id" value={restriction.id} />
          {restriction.organisation_id && <input type="hidden" name="organisation_id" value={restriction.organisation_id} />}
          <label className="block text-xs font-semibold text-slate-700">Request reconsideration
            <textarea required minLength={20} maxLength={4000} name="explanation" rows={4} className="mt-1 block w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm font-normal" />
          </label>
          <button className="mt-3 min-h-10 rounded-xl bg-brand-midnight px-4 text-sm font-semibold text-white">Submit appeal</button>
        </form>
      </li>)}
    </ul>
    <Link href="/settings" className="mt-6 inline-flex text-sm font-semibold text-brand-primary-contrast underline">Open account settings</Link>
  </div>;
}
