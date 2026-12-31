import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ProfileCompletionForm } from "@/features/profile/profile-completion-form";
import { loadStudentProfile } from "@/features/profile/server/data";
import { requireStudentUser } from "@/features/auth/server/access";

export const metadata = { title: "Complete your profile" };
export const dynamic = "force-dynamic";

type CompletionResult = { complete?: boolean; percentage?: number };

export default async function CompleteStudentProfilePage() {
  const { supabase, userId } = await requireStudentUser("/profile/complete");
  const [{ data: currentApproval }, { data: completionData }] = await Promise.all([
    supabase.rpc("student_current_verification"),
    supabase.rpc("student_profile_completion"),
  ]);
  if (!currentApproval) redirect("/verification/status");
  const completion = (completionData ?? {}) as CompletionResult;

  const profile = await loadStudentProfile(supabase, userId);
  return (
    <div className="mx-auto max-w-4xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-brand-ink" href="/verification/status"><ArrowLeft aria-hidden="true" className="size-4" />Verification status</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">One final step</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Complete your profile</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Your student affiliation has been approved. Add the required profile details below to open your Zevunio dashboard.</p>
      <Card className="mt-5 flex items-start gap-3 rounded-2xl border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div><p className="font-semibold">You’re verified!</p><p>Your approved academic record is shown as read-only. Any academic changes go through the existing review and reverification process.</p></div>
      </Card>
      <div className="mt-7"><ProfileCompletionForm completionPercentage={completion.percentage ?? 0} profile={profile} /></div>
      <p className="mt-6 text-xs leading-5 text-slate-500">Profile photos are private and the upload workflow is local-development-only while privacy review is pending. No real identity documents or profile images should be used for testing.</p>
    </div>
  );
}
