import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { CollegeRequestForm, StudentOnboardingForm } from "@/features/onboarding/student-onboarding-form";

export const metadata = { title: "Student profile setup" };
export const dynamic = "force-dynamic";

export default async function StudentOnboardingPage() {
  const { supabase, userId } = await requireAuthenticatedUser("/onboarding/student");
  const [profileResult, studentResult, collegesResult, branchesResult, interestsResult, selectedInterestsResult] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profiles").select("college_id, branch_id, academic_year, graduation_year").eq("user_id", userId).maybeSingle(),
    supabase.from("colleges").select("id, name, city, state").eq("is_active", true).order("name"),
    supabase.from("academic_branches").select("id, college_id, name").order("name"),
    supabase.from("interests").select("id, name").eq("is_active", true).order("name"),
    supabase.from("student_interests").select("interest_id").eq("user_id", userId),
  ]);

  const initial = studentResult.data;
  return (
    <div className="mx-auto max-w-4xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary" href="/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Back to your space</Link>
      <div className="mt-5 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Student setup</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Start with your campus.</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Add the academic details we need to tailor opportunities. The information here is student-claimed and does not count as college verification.</p>
      </div>

      <Card className="mt-8 rounded-[28px] p-5 sm:p-8">
        <StudentOnboardingForm
          branches={branchesResult.data ?? []}
          colleges={collegesResult.data ?? []}
          currentYear={new Date().getFullYear()}
          initialAcademicYear={initial?.academic_year ?? null}
          initialBranchId={initial?.branch_id ?? ""}
          initialCollegeId={initial?.college_id ?? ""}
          initialGraduationYear={initial?.graduation_year ?? null}
          initialInterestIds={(selectedInterestsResult.data ?? []).map(({ interest_id }) => interest_id)}
          initialName={profileResult.data?.display_name ?? ""}
          interests={interestsResult.data ?? []}
        />
      </Card>

      <Card className="mt-6 rounded-[28px] p-5 sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-brand-ink"><ShieldCheck aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="font-semibold text-brand-ink">Can’t find your college?</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Send a request for review. A new institution is never accepted automatically.</p>
          </div>
        </div>
        <CollegeRequestForm />
      </Card>
    </div>
  );
}
