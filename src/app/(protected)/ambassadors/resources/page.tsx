import Link from "next/link";
import { ExternalLink, FileText, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireStudentUser } from "@/features/auth/server/access";
import { getMyAmbassadorMemberships } from "@/features/ambassadors/server/data";
import { getMarketingResources } from "@/features/ambassadors/server/recognition-data";
import { RecognitionNavigation } from "@/features/ambassadors/components/recognition-navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Approved marketing resources | Zevunio" };

function safeHttps(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

export default async function AmbassadorResourcesPage(props: PageProps<"/ambassadors/resources">) {
  const { supabase } = await requireStudentUser("/ambassadors/resources");
  const params = await props.searchParams;
  const memberships = await getMyAmbassadorMemberships(supabase);
  const requested = typeof params.membership === "string" ? params.membership : "";
  const membership = memberships.find((item) => item.membership_id === requested)
    ?? memberships.find((item) => item.currently_authorized);
  let data: Awaited<ReturnType<typeof getMarketingResources>> | null = null;
  if (membership) {
    try {
      data = await getMarketingResources(supabase, membership.membership_id);
    } catch {
      return <main className="mx-auto max-w-5xl px-4 py-8">
        <Card role="alert" className="p-6">
          <h1 className="text-2xl font-semibold text-brand-ink">Approved resources are unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">Reload to retry. Unapproved campaign material is not shown.</p>
        </Card>
      </main>;
    }
  }
  const notice = typeof params.notice === "string" ? params.notice : null;
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <Link href="/ambassadors/dashboard" className="inline-flex min-h-10 items-center text-sm font-semibold text-slate-600">← Ambassador workspace</Link>
    <header>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-forest">Administrator-approved material</p>
      <h1 className="mt-2 text-3xl font-semibold text-brand-ink">Marketing resources</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Use each item only within its approved rights, campaign scope, and effective dates. Approval does not imply an institution or organization endorses Zevunio.</p>
    </header>
    <RecognitionNavigation current="/ambassadors/resources" />
    {notice && <p role="status" className="rounded-xl border border-brand-aqua bg-brand-pale px-4 py-3 text-sm text-brand-deep">{notice}</p>}
    {!membership ? <Card className="border-dashed p-6">
      <h2 className="font-semibold">No active ambassador membership</h2>
      <p className="mt-2 text-sm text-slate-600">Resources are available only to currently authorized members with the required scoped permission.</p>
    </Card> : !data?.enabled ? <Card className="border-amber-200 bg-amber-50 p-5">
      <p className="flex items-center gap-2 font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-5"/>Resource centre is disabled</p>
      <p className="mt-2 text-sm text-amber-900">No campaign resource is exposed while the administrator-controlled feature gate is off.</p>
    </Card> : data.rows.length === 0 ? <Card className="border-dashed p-6 text-sm text-slate-600">No current approved resources are available for this campaign and membership.</Card> :
      <section aria-label="Available approved resources" className="grid gap-3 md:grid-cols-2">
        {data.rows.map((item) => {
          const href = safeHttps(item.url);
          return <Card key={`${item.id}-${item.version}`} className="p-5">
            <div className="flex items-start gap-3">
              <FileText aria-hidden="true" className="mt-1 size-5 text-brand-forest" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-brand-forest">{item.category.replaceAll("_", " ")} · version {item.version}</p>
                <h2 className="mt-1 font-semibold text-brand-ink">{item.label}</h2>
                {item.description && <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>}
                <p className="mt-3 text-xs font-semibold text-slate-700">Approved use</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.instructions}</p>
                <p className="mt-3 text-xs font-semibold text-slate-700">Usage rights</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.usage_rights}</p>
                <p className="mt-3 text-xs font-semibold text-slate-700">Source provenance</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-500">{item.source_provenance}</p>
                {item.accessibility_text && <p className="mt-2 text-xs text-slate-500">Accessibility note: {item.accessibility_text}</p>}
                {item.expires_at && <p className="mt-2 text-xs text-amber-800">Expires {new Date(item.expires_at).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })} IST</p>}
                {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-10 items-center gap-2 font-semibold text-brand-forest">Open approved resource <ExternalLink aria-hidden="true" className="size-4" /></a> :
                  <p role="status" className="mt-4 text-sm text-amber-800">The resource destination is unavailable because it did not pass the HTTPS URL check.</p>}
              </div>
            </div>
          </Card>;
        })}
      </section>}
  </main>;
}
