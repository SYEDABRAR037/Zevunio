"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStudentUser } from "@/features/auth/server/access";

const MAX_SKILLS = 20;
const MAX_INTERESTS = 20;

function values(formData: FormData, key: string, max: number) {
  const raw = formData.getAll(key);
  if (raw.length > max || raw.some((value) => typeof value !== "string")) return null;
  return raw as string[];
}

function text(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key);
  return typeof value === "string" && value.length <= maxLength ? value.trim() : "";
}

function messageFor(errorText: string) {
  if (errorText.includes("LinkedIn")) return "Enter a valid LinkedIn personal profile URL.";
  if (errorText.includes("Instagram")) return "Enter a valid Instagram profile URL.";
  if (errorText.includes("GitHub")) return "Enter a valid GitHub profile URL.";
  if (errorText.includes("biography") || errorText.includes("bio")) return "Your About Me must contain 20 to 500 characters.";
  if (errorText.includes("skill")) return "Choose at least one valid skill and no more than 20.";
  if (errorText.includes("interest")) return "Choose at least one interest.";
  return "We could not save your profile. Review the fields and try again.";
}

export async function saveStudentProfileDraft(formData: FormData, complete = false) {
  const { supabase } = await requireStudentUser("/profile/complete");
  const skillIds = values(formData, "skillId", MAX_SKILLS);
  const customSkills = values(formData, "customSkill", MAX_SKILLS);
  const interestIds = values(formData, "interestId", MAX_INTERESTS);
  const customInterests = values(formData, "customInterest", 10);
  const opportunityTypeIds = values(formData, "opportunityTypeId", 20);
  const achievements = values(formData, "achievement", 10);
  if (!skillIds || !customSkills || !interestIds || !customInterests || !opportunityTypeIds || !achievements
    || skillIds.length + customSkills.length > MAX_SKILLS || interestIds.length + customInterests.length > MAX_INTERESTS
    || !customInterests.every((interest) => interest.trim().length >= 2 && interest.trim().length <= 80)) {
    return { ok: false, message: "Your selections exceed the supported limit." };
  }

  const payload = {
    p_display_name: text(formData, "displayName", 100),
    p_bio: text(formData, "bio", 500),
    p_linkedin_url: text(formData, "linkedin", 300),
    p_instagram_url: text(formData, "instagram", 300),
    p_github_url: text(formData, "github", 300),
    p_portfolio_url: text(formData, "portfolio", 500),
    p_achievements: achievements.map((value) => value.trim()).filter(Boolean),
    p_skill_ids: skillIds,
    p_custom_skills: customSkills,
    p_interest_ids: interestIds,
  };
  const { error } = await supabase.rpc("save_student_profile_details", payload);
  if (error) return { ok: false, message: messageFor(error.message) };
  const { error: preferenceError } = await supabase.rpc("save_student_discovery_preferences", {
    p_interest_ids: interestIds,
    p_custom_interests: customInterests,
    p_explore_everything: formData.get("exploreEverything") === "true",
    p_opportunity_type_ids: opportunityTypeIds,
    p_require_interest: complete,
  });
  if (preferenceError) return { ok: false, message: messageFor(preferenceError.message) };

  revalidatePath("/profile");
  revalidatePath("/profile/complete");
  revalidatePath("/dashboard");
  const { data: completionData, error: completionError } = await supabase.rpc("student_profile_completion");
  if (completionError) return { ok: false, message: "We could not confirm profile completion. Please try again." };
  const completion = completionData as { complete?: boolean; percentage?: number; missing_fields?: string[] } | null;
  if (!complete) return { ok: true, message: "Your progress has been saved.", percentage: completion?.percentage ?? 0 };
  if (!completion?.complete) {
    const missing = completion?.missing_fields?.join(", ") ?? "required profile details";
    return { ok: false, message: `Complete the remaining requirements before continuing. Missing: ${missing.replaceAll("_", " ")}.` };
  }
  redirect("/dashboard");
}
