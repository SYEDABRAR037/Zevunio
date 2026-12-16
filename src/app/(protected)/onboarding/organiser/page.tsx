import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { OrganiserOnboardingForm } from "@/features/onboarding/organiser-onboarding-form";

export const metadata = { title: "Organiser application" };
export const dynamic = "force-dynamic";

export default async function OrganiserOnboardingPage() {
  const { supabase, userId } = await requireAuthenticatedUser("/onboarding/organiser");
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle();

  return (
    <div className="mx-auto max-w-3xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href="/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Back to your space</Link>
      <div className="mt-5 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Organiser setup</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Introduce your organisation.</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Tell us who you represent. An authorised reviewer checks each application before organiser publishing access is granted.</p>
      </div>
      <Card className="mt-8 rounded-[28px] p-5 sm:p-8">
        <OrganiserOnboardingForm initialName={profile?.display_name ?? ""} />
      </Card>
      <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-primary-contrast" />Verification files are not collected on this page. The document upload step will use the private review flow.</p>
    </div>
  );
}
