import Link from "next/link";
import { Building2 } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Card } from "@/components/ui/card";
import { AcceptInvitationForm } from "@/features/organiser/accept-invitation-form";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";

export const metadata = noIndexMetadata("Accept organisation invitation");
export const dynamic = "force-dynamic";

export default function AcceptOrganisationInvitationPage() {
  return <main className="min-h-screen bg-brand-background px-4 py-12 sm:px-8">
    <div className="mx-auto max-w-xl">
      <BrandMark />
      <Card className="mt-10 rounded-[28px] p-6 sm:p-9">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand-pale text-brand-primary-contrast"><Building2 aria-hidden="true" className="size-6" /></span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Organisation team</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Accept your invitation</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Sign in with the confirmed email address that received this single-use link. Your role applies only to the invited organisation.</p>
        <AcceptInvitationForm />
      </Card>
      <p className="mt-5 text-center text-sm text-slate-500"><Link className="font-semibold text-brand-primary-contrast hover:underline" href="/">Back to Zevunio</Link></p>
    </div>
  </main>;
}
