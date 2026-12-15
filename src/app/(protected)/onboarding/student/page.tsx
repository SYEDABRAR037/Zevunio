import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { StudentOnboardingForm } from "@/features/onboarding/student-onboarding-form";

export const metadata = { title: "Student profile setup" };
export const dynamic = "force-dynamic";

export default async function StudentOnboardingPage() {
  const { supabase, userId } = await requireAuthenticatedUser("/onboarding/student");
  const [profileResult, studentResult, interestsResult, selectedInterestsResult] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profiles").select("college_id, branch_id, academic_year, graduation_year").eq("user_id", userId).maybeSingle(),
    supabase.from("interests").select("id, name").eq("is_active", true).order("name"),
    supabase.from("student_interests").select("interest_id").eq("user_id", userId),
  ]);

  const initial = studentResult.data;
  const [collegeResult, programmeResult] = await Promise.all([
    initial?.college_id
      ? supabase.from("colleges").select("id, name, city, district, state").eq("id", initial.college_id).maybeSingle()
      : Promise.resolve({ data: null }),
    initial?.branch_id
      ? supabase.from("academic_branches").select("id, college_id, name, discipline, duration_years").eq("id", initial.branch_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const initialProgramme = programmeResult.data;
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
          currentYear={new Date().getFullYear()}
          initialCollege={collegeResult.data}
          initialProgramme={initialProgramme ? {
            id: initialProgramme.id,
            name: initialProgramme.name,
            discipline: initialProgramme.discipline,
            duration_years: initialProgramme.duration_years,
            is_general: initialProgramme.college_id === null,
          } : null}
          initialAcademicYear={initial?.academic_year ?? null}
          initialGraduationYear={initial?.graduation_year ?? null}
          initialInterestIds={(selectedInterestsResult.data ?? []).map(({ interest_id }) => interest_id)}
          initialName={profileResult.data?.display_name ?? ""}
          interests={interestsResult.data ?? []}
        />
      </Card>
    </div>
  );
}
