import Link from "next/link";
import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAdministrator } from "@/features/auth/server/access";
import { getAdminAmbassadorCampaigns, getAdminAmbassadorCampaignResources } from "@/features/ambassadors/server/workspace-data";
import { addAmbassadorCampaignResourceAction } from "@/features/ambassadors/workspace-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Approved ambassador resources" };

export default async function AdminAmbassadorResourcesPage(props: PageProps<"/admin/ambassadors/campaigns/resources">) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/campaigns");
  const query = await props.searchParams;
  const campaigns = await getAdminAmbassadorCampaigns(supabase);
  const selectedId = typeof query.campaign === "string" && campaigns.rows.some((item) => item.campaign_id === query.campaign) ? query.campaign : "";
  const resources = selectedId ? await getAdminAmbassadorCampaignResources(supabase, selectedId) : [];
  const notice = typeof query.notice === "string" ? query.notice.slice(0, 180) : "";
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
    <Link href="/admin/ambassadors/campaigns" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft aria-hidden="true" className="size-4"/>Campaign management</Link>
    <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Administrator workspace</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Approved campaign resources</h1><p className="mt-2 text-sm leading-6 text-slate-600">Add credential-free HTTPS destinations after reviewing them. Zevunio stores the link and never fetches it.</p></header>
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
    <form method="get" className="grid gap-3 sm:grid-cols-[1fr_auto]"><label className="text-sm font-semibold">Campaign<select name="campaign" defaultValue={selectedId} required className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal"><option value="">Select a campaign</option>{campaigns.rows.map((campaign) => <option key={campaign.campaign_id} value={campaign.campaign_id}>{campaign.title} · {campaign.status}</option>)}</select></label><button className="min-h-11 self-end rounded-lg border border-slate-300 px-4 text-sm font-semibold">Open resources</button></form>
    {selectedId && <><Card className="border-amber-200 bg-amber-50 p-4"><p className="flex items-center gap-2 text-sm font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-4"/>Only reviewed HTTPS resources should be added.</p><p className="mt-1 text-sm text-amber-900">Do not include student lists, private contact details or personal files.</p></Card><Card className="p-5"><h2 className="font-semibold text-brand-ink">Add resource</h2><form action={addAmbassadorCampaignResourceAction} className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto]"><input type="hidden" name="campaign_id" value={selectedId}/><label className="text-xs font-semibold">Label<input required name="label" minLength={2} maxLength={120} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"/></label><label className="text-xs font-semibold">HTTPS URL<input required type="url" name="url" maxLength={2048} placeholder="https://example.org/resource" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"/></label><button className="min-h-10 self-end rounded-lg bg-brand-ink px-3 text-sm font-semibold text-white">Approve resource</button></form></Card><section aria-labelledby="resource-list"><h2 id="resource-list" className="text-xl font-semibold text-brand-ink">Current resources</h2>{resources.length===0?<Card className="mt-3 border-dashed p-5 text-sm text-slate-600">No resources are attached to this campaign.</Card>:<ul className="mt-3 space-y-2">{resources.map((resource)=><li key={resource.id}><Card className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"><div><p className="font-semibold text-brand-ink">{resource.label}</p><p className="mt-1 text-xs text-slate-500">{resource.active?"Active":"Inactive"} · approved {new Date(resource.approved_at).toLocaleString("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"})} IST</p></div><a href={resource.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-forest underline underline-offset-2">Review destination<ExternalLink aria-hidden="true" className="size-4"/><span className="sr-only">opens in a new tab</span></a></Card></li>)}</ul>}</section></>}
  </main>;
}
