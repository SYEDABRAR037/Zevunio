import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Handshake, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getPartnershipProposals } from "@/features/ambassadors/server/recognition-data";
import { savePartnershipDraftAction, submitPartnershipProposalAction, withdrawPartnershipProposalAction } from "@/features/ambassadors/recognition-actions";
import { RecognitionNavigation } from "@/features/ambassadors/components/recognition-navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campus collaboration proposals | Zevunio" };

export default async function AmbassadorPartnershipsPage(props: PageProps<"/ambassadors/partnerships">) {
  const { supabase } = await requireStudentUser("/ambassadors/partnerships");
  const params = await props.searchParams;
  const memberships = await getMyAmbassadorMemberships(supabase);
  const requested = typeof params.membership === "string" ? params.membership : "";
  const membership = memberships.find((item) => item.membership_id === requested) ?? memberships.find((item) => item.currently_authorized);
  let proposalData: Awaited<ReturnType<typeof getPartnershipProposals>> = { enabled: false, rows: [] };
  let enabled = false;
  if (membership) { try { proposalData = await getPartnershipProposals(supabase, membership.membership_id); enabled = proposalData.enabled; } catch { enabled = false; } }
  const notice = typeof params.notice === "string" ? params.notice : null;
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <Link href="/ambassadors/dashboard" className="inline-flex min-h-10 items-center text-sm font-semibold text-slate-600">← Ambassador workspace</Link>
    <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Campus outreach</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Collaboration proposals</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Submit a private proposal for an administrator to review. Do not include personal phone numbers, student lists, private email addresses, or identity documents. Approval is not a formal partnership and does not authorize name or logo use.</p></header>
    <RecognitionNavigation current="/ambassadors/partnerships"/>
    {notice && <p role="status" className="rounded-xl border border-brand-aqua bg-brand-pale px-4 py-3 text-sm text-brand-deep">{notice}</p>}
    {!membership ? <Card className="border-dashed p-6"><h2 className="font-semibold">No active ambassador membership</h2><p className="mt-2 text-sm text-slate-600">A current membership with scoped campus-outreach permission is required.</p></Card> : !enabled ? <Card role="alert" className="border-amber-200 bg-amber-50 p-5"><p className="flex items-center gap-2 font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-5"/>Proposal access is unavailable</p><p className="mt-2 text-sm text-amber-900">The feature may be disabled or current scoped membership permission may not allow campus outreach.</p></Card> : <>
      <Card className="p-5"><h2 className="flex items-center gap-2 text-lg font-semibold text-brand-ink"><Handshake aria-hidden="true" className="size-5 text-brand-forest"/>Save a private draft</h2><form action={savePartnershipDraftAction} className="mt-4 grid gap-3 sm:grid-cols-2"><input type="hidden" name="membership_id" value={membership.membership_id}/><input type="hidden" name="idempotency_key" value={randomUUID()}/>
        <label className="text-sm font-semibold">Proposal type<select name="category" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal">{[["student_club","Student club"],["technical_society","Technical society"],["entrepreneurship_cell","Entrepreneurship cell"],["placement_awareness","Placement awareness"],["college_fest","College fest"],["hackathon","Hackathon"],["opportunity_workshop","Opportunity workshop"],["campus_launch","Campus launch"]].map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <label className="text-sm font-semibold">Organisation or group name<input required minLength={2} maxLength={160} name="organisation_name" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"/></label>
        <label className="text-sm font-semibold sm:col-span-2">Objective<textarea required minLength={20} maxLength={2000} rows={3} name="objective" className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-normal"/></label>
        <label className="text-sm font-semibold sm:col-span-2">Proposed activities<textarea required minLength={20} maxLength={3000} rows={4} name="activities" className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-normal"/></label>
        <label className="text-sm font-semibold">Expected month<input type="date" name="expected_month" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"/></label>
        <label className="text-sm font-semibold">Estimated participants<input type="number" min={0} max={100000} name="expected_participation" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"/></label>
        <label className="text-sm font-semibold sm:col-span-2">Public organisation website, optional<input type="url" name="website" placeholder="https://example.org" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 font-normal"/><span className="mt-1 block text-xs font-normal text-slate-500">This must be a public HTTPS page. It is not a contact or authorization record.</span></label>
        <label className="text-sm font-semibold sm:col-span-2">Additional summary<textarea maxLength={3000} rows={2} name="summary" className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-normal"/></label>
        <button className="min-h-10 justify-self-start rounded-lg bg-brand-ink px-4 text-sm font-semibold text-white sm:col-span-2">Save private draft</button>
      </form></Card>
      <section aria-labelledby="proposal-history"><h2 id="proposal-history" className="text-xl font-semibold text-brand-ink">Your proposals</h2>{proposalData.rows.length===0?<Card className="mt-3 border-dashed p-5 text-sm text-slate-600">No proposals have been saved.</Card>:<div className="mt-3 space-y-3">{proposalData.rows.map((item)=><Card key={item.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-brand-ink">{item.organisation_name}</h3><p className="mt-1 text-xs capitalize text-slate-500">{item.category.replaceAll("_"," ")} · {item.status.replaceAll("_"," ")}</p></div><p className="text-xs text-slate-500">Updated {new Date(item.updated_at).toLocaleDateString("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"})} IST</p></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.objective}</p>{item.feedback&&<p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><span className="font-semibold">Reviewer feedback: </span>{item.feedback}</p>}{enabled&&(item.status==="draft"||item.status==="changes_requested")?<form action={submitPartnershipProposalAction} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="membership_id" value={membership.membership_id}/><input type="hidden" name="proposal_id" value={item.id}/><button className="min-h-10 rounded-lg bg-brand-ink px-3 text-sm font-semibold text-white">Submit for review</button></form>:null}{enabled&&["draft","submitted","changes_requested"].includes(item.status)&&<form action={withdrawPartnershipProposalAction} className="mt-2"><input type="hidden" name="membership_id" value={membership.membership_id}/><input type="hidden" name="proposal_id" value={item.id}/><button className="min-h-10 rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-800">Withdraw proposal</button></form>}{item.status==="approved"&&<p className="mt-3 text-xs font-semibold text-amber-800">Approved for internal planning only. Separate written authorization is required before partnership or logo claims.</p>}</Card>)}</div>}</section>
    </>}
  </main>;
}
