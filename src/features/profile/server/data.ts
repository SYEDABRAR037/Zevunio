import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type StudentProfileData = {
  displayName: string;
  bio: string;
  hasPhoto: boolean;
  social: { linkedin: string; instagram: string; github: string; portfolio: string; achievements: string[] };
  skills: Array<{ id: string | null; name: string }>;
  interests: Array<{ id: string; name: string; selected: boolean }>;
  catalogSkills: Array<{ id: string; name: string }>;
  academic: { institution: string; location: string; course: string; branch: string; academicYear: string; graduationYear: string; reverification: boolean };
  email: string;
};

export async function loadStudentProfile(supabase: ServerSupabaseClient, userId: string): Promise<StudentProfileData> {
  const [profileResult, profileDetailsResult, studentResult, socialResult, skillsResult, selectedInterestsResult, catalogSkillsResult, interestsResult, authResult] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    supabase.rpc("my_student_profile_details"),
    supabase.from("student_profiles").select("college_id,branch_id,academic_year,graduation_year,verified_college_id,verified_branch_id,verified_academic_year,verified_graduation_year,education_level,verified_education_level,course_id,verified_course_id,custom_course_name,verified_custom_course_name,custom_specialisation_name,verified_custom_specialisation_name,academic_reverification_required_at").eq("user_id", userId).maybeSingle(),
    supabase.from("student_social_profiles").select("linkedin_url,instagram_url,github_url,portfolio_url,achievements").eq("user_id", userId).maybeSingle(),
    supabase.from("student_profile_skills").select("skill_id,custom_skill_name").eq("user_id", userId),
    supabase.from("student_interests").select("interest_id").eq("user_id", userId),
    supabase.from("skills").select("id,name").eq("is_active", true).order("name"),
    supabase.from("interests").select("id,name").eq("is_active", true).order("name"),
    supabase.auth.getUser(),
  ]);
  const student = studentResult.data;
  const [collegeResult, courseResult, branchResult] = await Promise.all([
    student?.verified_college_id ? supabase.from("colleges").select("name,city,state").eq("id", student.verified_college_id).maybeSingle() : Promise.resolve({ data: null }),
    student?.verified_course_id ? supabase.from("academic_courses").select("name").eq("id", student.verified_course_id).maybeSingle() : Promise.resolve({ data: null }),
    student?.verified_branch_id ? supabase.from("academic_branches").select("name").eq("id", student.verified_branch_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const interestIds = new Set((selectedInterestsResult.data ?? []).map(({ interest_id }) => interest_id));
  const profileDetails = profileDetailsResult.data as { bio?: string | null; photo_available?: boolean } | null;
  const catalogSkills = (catalogSkillsResult.data ?? []).map(({ id, name }) => ({ id, name }));
  const skillNames = new Map(catalogSkills.map(({ id, name }) => [id, name]));
  const skills = (skillsResult.data ?? []).map(({ skill_id, custom_skill_name }) => ({ id: skill_id, name: skill_id ? skillNames.get(skill_id) ?? "Unavailable skill" : custom_skill_name ?? "" }));
  const state = collegeResult.data?.state ?? "";
  const city = collegeResult.data?.city ?? "";
  const academicYear = student?.verified_academic_year ?? null;
  const educationLevel = student?.verified_education_level ?? student?.education_level ?? null;
  const academicYearLabel = educationLevel === "higher_secondary"
    ? academicYear === 1 ? "Class 11" : academicYear === 2 ? "Class 12" : ""
    : academicYear ? `${academicYear}${academicYear === 1 ? "st" : academicYear === 2 ? "nd" : academicYear === 3 ? "rd" : "th"} Year` : "";
  return {
    displayName: profileResult.data?.display_name ?? "",
    bio: profileDetails?.bio ?? "",
    hasPhoto: Boolean(profileDetails?.photo_available),
    social: {
      linkedin: socialResult.data?.linkedin_url ?? "", instagram: socialResult.data?.instagram_url ?? "", github: socialResult.data?.github_url ?? "",
      portfolio: socialResult.data?.portfolio_url ?? "", achievements: socialResult.data?.achievements ?? [],
    },
    skills,
    interests: (interestsResult.data ?? []).map(({ id, name }) => ({ id, name, selected: interestIds.has(id) })),
    catalogSkills,
    academic: {
      institution: collegeResult.data?.name ?? (student?.verified_college_id ? "Institution details unavailable" : "Awaiting verification"),
      location: [city, state].filter(Boolean).join(", "),
      course: courseResult.data?.name ?? student?.verified_custom_course_name ?? student?.custom_course_name ?? "",
      branch: branchResult.data?.name ?? student?.verified_custom_specialisation_name ?? student?.custom_specialisation_name ?? "",
      academicYear: academicYearLabel,
      graduationYear: student?.verified_graduation_year?.toString() ?? "",
      reverification: Boolean(student?.academic_reverification_required_at),
    },
    email: authResult.data.user?.email ?? "",
  };
}
