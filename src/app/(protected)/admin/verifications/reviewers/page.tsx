import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { AdminNavigation } from "@/features/moderation/admin-navigation";
import { setVerificationReviewerCapabilityAction } from "@/features/moderation/actions";
import { requireAdministrator } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verification reviewer access | Zevunio" };

type Reviewer = { reviewer_id: string; display_name: string; is_verification_reviewer: boolean; account_restricted: boolean };

export default async function VerificationReviewerAccessPage({ searchParams }: { searchParams: Promise<{ error?: string; updated?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireAdministrator("/admin/verifications/reviewers");
  const { data, error } = await supabase.rpc("admin_verification_reviewer_directory");
  const reviewers = (data ?? []) as Reviewer[];
  return <div className="mx-auto max-w-5xl">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Administrator control</p>
    <h1 className="mt-2 text-3xl font-semibold text-brand-ink">Verification reviewer access</h1>
    <AdminNavigation administrator />
    <p className="max-w-3xl text-sm leading-6 text-slate-600">Content moderation does not grant access to student or organisation identity evidence. Administrators retain verification access; only an administrator can explicitly grant this limited capability to an existing moderator.</p>
    {params.updated && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Verification reviewer access was updated and recorded in the audit log.</p>}
    {params.error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">The capability change was rejected. Refresh the current reviewer list and try again.</p>}
    {error ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Reviewer capabilities are unavailable. No access was changed.</p>
      : !reviewers.length ? <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-600">No platform moderators are currently available for verification assignment.</p>
      : <div className="mt-5 space-y-3">{reviewers.map((reviewer) => <article key={reviewer.reviewer_id} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-pale text-brand-primary-contrast"><ShieldCheck aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-brand-ink">{reviewer.display_name}</h2><p className="mt-1 text-xs text-slate-500">Moderator · {reviewer.account_restricted ? "Account restricted" : reviewer.is_verification_reviewer ? "Verification review enabled" : "Content moderation only"}</p><p className="mt-1 text-xs text-slate-500">Reviewer ID ending {reviewer.reviewer_id.slice(-8)}</p></div></div>
        <form action={setVerificationReviewerCapabilityAction}><input type="hidden" name="user_id" value={reviewer.reviewer_id} /><input type="hidden" name="enabled" value={reviewer.is_verification_reviewer ? "false" : "true"} /><button disabled={reviewer.account_restricted && !reviewer.is_verification_reviewer} className={`min-h-11 rounded-xl px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${reviewer.is_verification_reviewer ? "border border-rose-200 text-rose-800 hover:bg-rose-50" : "bg-brand-ink text-white hover:bg-slate-800"}`}>{reviewer.is_verification_reviewer ? "Remove verification access" : "Grant verification access"}</button></form>
      </article>)}</div>}
    <Link href="/admin/verifications" className="mt-6 inline-flex text-sm font-semibold text-brand-primary-contrast underline">Back to verification queue</Link>
  </div>;
}
