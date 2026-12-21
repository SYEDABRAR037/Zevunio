import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

export async function getOrganiserOpportunityCatalog(supabase: SupabaseClient<Database>) {
  const [categoriesResult, typesResult, coursesResult, branchesResult, statesResult, interestsResult, skillsResult] = await Promise.all([
    supabase.from("categories").select("id,name,slug,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("opportunity_types").select("id,name,category_id,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("academic_courses").select("id,name,typical_duration_years").eq("is_active", true).neq("course_kind", "higher_secondary_stream").order("name").limit(200),
    supabase.from("academic_branches").select("id,name,course_id").not("course_id", "is", null).order("name").limit(500),
    supabase.from("indian_states").select("name").order("name"),
    supabase.from("interests").select("id,name").eq("is_active", true).order("name").limit(100),
    supabase.from("skills").select("id,name").eq("is_active", true).order("name").limit(100),
  ]);
  if (categoriesResult.error || typesResult.error || coursesResult.error || branchesResult.error || statesResult.error || interestsResult.error || skillsResult.error) {
    throw new Error("The organiser opportunity reference catalog could not be loaded.");
  }
  return {
    categories: categoriesResult.data ?? [],
    types: typesResult.data ?? [],
    courses: coursesResult.data ?? [],
    branches: branchesResult.data ?? [],
    states: (statesResult.data ?? []).map(({ name }) => name),
    interests: interestsResult.data ?? [],
    skills: skillsResult.data ?? [],
  };
}
