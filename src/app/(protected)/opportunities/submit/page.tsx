import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { DiscoveryShell } from "@/features/opportunities/discovery-shell";
import { OpportunitySubmissionForm } from "@/features/opportunities/submission-form";

export const metadata = { title: "Submit an opportunity" };
export const dynamic = "force-dynamic";

export default async function SubmitOpportunityPage() {
  const { supabase } = await requireOpportunityStudent("/opportunities/submit");
  const [categories, types, interests, skills] = await Promise.all([
    supabase.from("categories").select("id,name,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("opportunity_types").select("id,name,category_id,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("interests").select("id,name").eq("is_active", true).order("name"),
    supabase.from("skills").select("id,name").eq("is_active", true).order("name"),
  ]);
  const failed = Boolean(categories.error || types.error || interests.error || skills.error);

  return <DiscoveryShell active="/opportunities/submit">
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:underline"><ArrowLeft aria-hidden="true" className="size-4" />Back to discover</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-brand-ink">Submit an opportunity</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Help other students find worthwhile opportunities. Your listing will remain private while a reviewer checks it.</p>
      <Card className="mt-6 rounded-2xl p-5 sm:p-7"><div className="mb-6 flex items-start gap-3 rounded-xl bg-brand-pale p-4"><ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-primary-contrast" /><p className="text-sm leading-6 text-slate-700">Only verified students with a complete Zevunio profile can submit. Student listings are never published directly. Use links from the official host and do not include private information.</p></div>
        {failed ? <p role="alert" className="text-sm text-rose-700">The opportunity catalog could not be loaded. Reload this page to retry.</p> : <OpportunitySubmissionForm categories={categories.data ?? []} types={types.data ?? []} interests={interests.data ?? []} skills={skills.data ?? []} />}
      </Card>
    </div>
  </DiscoveryShell>;
}
