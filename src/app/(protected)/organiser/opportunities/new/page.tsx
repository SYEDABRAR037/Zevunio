import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OpportunityAuthoringForm } from "@/features/organiser/opportunity-authoring-form";
import { requireOrganisationWorkspace } from "@/features/organiser/access";
import { getOrganiserOpportunityCatalog } from "@/features/organiser/queries";
import { verificationUploadsEnabled } from "@/features/verification/local-only";

export const metadata = { title: "Create an opportunity" };
export const dynamic = "force-dynamic";

export default async function NewOrganiserOpportunityPage({ searchParams }: { searchParams: Promise<{ organisation?: string }> }) {
  const { organisation } = await searchParams;
  const { supabase, workspace } = await requireOrganisationWorkspace(organisation, ["owner", "admin", "publisher", "editor"], "/organiser/opportunities/new");
  const catalog = await getOrganiserOpportunityCatalog(supabase);
  const canPublish = workspace.verificationStatus === "approved" && ["owner", "admin", "publisher"].includes(workspace.permission);
  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href={`/organiser/opportunities?organisation=${workspace.id}`}><ArrowLeft aria-hidden="true" className="size-4" />Opportunities</Link>
      <div className="my-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{workspace.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Create an opportunity</h1><p className="mt-2 text-sm leading-6 text-slate-600">Save a private draft or submit a complete listing for independent review. Only the approved version can appear in student discovery.</p></div>
      <OpportunityAuthoringForm organisationId={workspace.id} {...catalog} canPublish={canPublish} mediaUploadsEnabled={verificationUploadsEnabled()} />
    </div>
  );
}
