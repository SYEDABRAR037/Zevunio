import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import type { InterestCategoryOption, InterestOption, OpportunityTypeOption } from "@/features/interests/interest-preference-selector";
import { StudentOnboardingForm } from "@/features/onboarding/student-onboarding-form";

export const metadata = { title: "Student profile setup" };
export const dynamic = "force-dynamic";

export default async function StudentOnboardingPage() {
  const { supabase, userId } = await requireAuthenticatedUser("/onboarding/student");
  const [profileResult, studentResult, categoriesResult, interestsResult, selectedInterestsResult, customInterestsResult, discoveryResult, opportunityTypesResult, selectedOpportunityTypesResult, opportunityCategoriesResult, statesResult] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profiles").select("college_id, branch_id, course_id, education_level, academic_year, graduation_year, programme_duration_years, custom_institution_name, custom_institution_type, custom_institution_state, custom_institution_city, custom_institution_website, custom_course_name, custom_specialisation_name").eq("user_id", userId).maybeSingle(),
    supabase.from("interest_categories").select("id,name,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("interests").select("id,name,category_id,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("student_interests").select("interest_id").eq("user_id", userId),
    supabase.from("student_custom_interests").select("name").eq("user_id", userId).order("created_at"),
    supabase.from("student_discovery_preferences").select("explore_everything,all_opportunity_types").eq("user_id", userId).maybeSingle(),
    supabase.from("opportunity_types").select("id,name,category_id,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("student_opportunity_preferences").select("opportunity_type_id").eq("user_id", userId),
    supabase.from("categories").select("id,name").eq("is_active", true),
    supabase.from("indian_states").select("name, region_kind").order("name"),
  ]);

  const opportunityCategoryNames = new Map((opportunityCategoriesResult.data ?? []).map(({ id, name }) => [id, name]));
  const interestCategories: InterestCategoryOption[] = (categoriesResult.data ?? []).map(({ id, name, sort_order }) => ({ id, name, sortOrder: sort_order }));
  const interests: InterestOption[] = (interestsResult.data ?? []).map(({ id, name, category_id, sort_order }) => ({ id, name, categoryId: category_id, sortOrder: sort_order }));
  const opportunityTypes: OpportunityTypeOption[] = (opportunityTypesResult.data ?? []).map(({ id, name, category_id, sort_order }) => ({
    id, name, categoryId: category_id, categoryName: opportunityCategoryNames.get(category_id) ?? "Other opportunities", sortOrder: sort_order,
  }));

  const initial = studentResult.data;
  const [collegeResult, courseResult, branchResult] = await Promise.all([
    initial?.college_id
      ? supabase.from("colleges").select("id, name, city, district, state").eq("id", initial.college_id).maybeSingle()
      : Promise.resolve({ data: null }),
    initial?.course_id
      ? supabase.from("academic_courses").select("id, code, name, education_level, course_kind, discipline, minimum_duration_years, typical_duration_years, maximum_duration_years, requires_specialisation").eq("id", initial.course_id).maybeSingle()
      : Promise.resolve({ data: null }),
    initial?.branch_id
      ? supabase.from("academic_branches").select("id, course_id, name, discipline, is_course_legacy_alias").eq("id", initial.branch_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const initialCourse = courseResult.data;
  const initialBranch = branchResult.data;
  return (
    <div className="mx-auto max-w-4xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href="/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Back to your space</Link>
      <div className="mt-5 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Student setup</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl">Start with your campus.</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Add the academic details we need to tailor opportunities. The information here is student-claimed and does not count as college verification.</p>
      </div>

      <Card className="mt-8 rounded-[28px] p-5 sm:p-8">
        <StudentOnboardingForm
          currentYear={new Date().getFullYear()}
          initialCollege={collegeResult.data}
          initialCourse={initialCourse}
          initialSpecialisation={initialBranch && initialCourse && initialBranch.course_id === initialCourse.id && !initialBranch.is_course_legacy_alias ? {
            id: initialBranch.id, name: initialBranch.name, discipline: initialBranch.discipline, is_general: true,
          } : null}
          initialCustomInstitutionName={initial?.custom_institution_name ?? ""}
          initialCustomInstitutionType={initial?.custom_institution_type ?? ""}
          initialCustomInstitutionState={initial?.custom_institution_state ?? ""}
          initialCustomInstitutionCity={initial?.custom_institution_city ?? ""}
          initialCustomInstitutionWebsite={initial?.custom_institution_website ?? ""}
          initialCustomCourseName={initial?.custom_course_name ?? ""}
          initialCustomSpecialisationName={initial?.custom_specialisation_name ?? ""}
          initialAcademicYear={initial?.academic_year ?? null}
          initialEducationLevel={initial?.education_level ?? "undergraduate"}
          initialProgrammeDuration={initial?.programme_duration_years ?? initialCourse?.typical_duration_years ?? null}
          initialGraduationYear={initial?.graduation_year ?? null}
          initialDiscoveryPreferences={{
            interestIds: (selectedInterestsResult.data ?? []).map(({ interest_id }) => interest_id),
            customInterests: (customInterestsResult.data ?? []).map(({ name }) => name),
            exploreEverything: discoveryResult.data?.explore_everything ?? false,
            opportunityTypeIds: (selectedOpportunityTypesResult.data ?? []).map(({ opportunity_type_id }) => opportunity_type_id),
          }}
          initialName={profileResult.data?.display_name ?? ""}
          interestCategories={interestCategories}
          interests={interests}
          opportunityTypes={opportunityTypes}
          states={statesResult.data ?? []}
        />
      </Card>
    </div>
  );
}
