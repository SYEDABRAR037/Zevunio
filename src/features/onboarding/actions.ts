"use server";

import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export type OnboardingActionState = {
  error?: string;
  message?: string;
};

function readText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveStudentOnboardingAction(
  _previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const displayName = readText(formData, "display_name");
  const collegeId = readText(formData, "college_id");
  const branchId = readText(formData, "branch_id");
  const academicYear = Number(readText(formData, "academic_year"));
  const graduationYear = Number(readText(formData, "graduation_year"));
  const interestIds = formData.getAll("interest_ids").filter((value): value is string => typeof value === "string");
  const adultPilotAttested = formData.get("adult_pilot_attested") === "on";

  if (
    displayName.length < 2
    || displayName.length > 100
    || !collegeId
    || !branchId
    || !Number.isInteger(academicYear)
    || academicYear < 1
    || academicYear > 8
    || !Number.isInteger(graduationYear)
    || interestIds.length < 1
    || interestIds.length > 12
    || !adultPilotAttested
  ) {
    return { error: "Review each section and complete the required fields before saving." };
  }

  const { supabase } = await requireAuthenticatedUser("/onboarding/student");
  const { error } = await supabase.rpc("save_student_onboarding", {
    p_display_name: displayName,
    p_college_id: collegeId,
    p_branch_id: branchId,
    p_academic_year: academicYear,
    p_graduation_year: graduationYear,
    p_interest_ids: interestIds,
    p_adult_pilot_attested: adultPilotAttested,
  });

  if (error) {
    return { error: "We couldn’t save these details. Check the college, branch, year and interests, then try again." };
  }

  redirect("/verification/status?onboarding=complete");
}

export async function saveStudentOnboardingDraftAction(formData: FormData): Promise<OnboardingActionState> {
  const displayName = readText(formData, "display_name");
  const collegeId = readText(formData, "college_id");
  const branchId = readText(formData, "branch_id");
  const academicYear = Number(readText(formData, "academic_year"));
  const graduationYear = Number(readText(formData, "graduation_year"));
  const interestIds = formData.getAll("interest_ids").filter((value): value is string => typeof value === "string");

  if (displayName.length < 2 || displayName.length > 100 || !collegeId || !branchId
    || !Number.isInteger(academicYear) || academicYear < 1 || academicYear > 8
    || !Number.isInteger(graduationYear) || interestIds.length > 12) {
    return { error: "Complete the required study details before continuing." };
  }

  const { supabase } = await requireAuthenticatedUser("/onboarding/student");
  const { error } = await supabase.rpc("save_student_onboarding_draft", {
    p_display_name: displayName,
    p_college_id: collegeId,
    p_branch_id: branchId,
    p_academic_year: academicYear,
    p_graduation_year: graduationYear,
    p_interest_ids: interestIds,
  });
  if (error) return { error: "We couldn’t save your progress. Check the selected institution and programme, then retry." };
  return { message: "Your progress is saved. You can return to this setup later." };
}

export async function submitCollegeRequestAction(
  _previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const name = readText(formData, "college_name");
  const state = readText(formData, "college_state");
  const city = readText(formData, "college_city");
  const website = readText(formData, "college_website");

  if (name.length < 3 || state.length < 2 || city.length < 2 || (website && !website.startsWith("https://"))) {
    return { error: "Enter a college name, state and city. A website, if provided, must use HTTPS." };
  }

  const { supabase } = await requireAuthenticatedUser("/onboarding/student");
  const { data: requestId, error } = await supabase.rpc("submit_college_request", {
    p_name: name,
    p_state: state,
    p_city: city,
    p_website_url: website || undefined,
  });

  if (error) {
    return { error: "We couldn’t submit this request. A recent request may still be under review." };
  }

  return { message: `Request submitted. Status: pending review. It won’t be added automatically.${requestId ? ` Reference ${requestId.slice(0, 8)}.` : ""}` };
}

export async function createOrganisationApplicationAction(
  _previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const name = readText(formData, "organisation_name");
  const organisationType = readText(formData, "organisation_type");
  const officialEmail = readText(formData, "official_email").toLowerCase();
  const website = readText(formData, "website_url");
  const representativeName = readText(formData, "representative_name");
  const affiliatedCollegeId = readText(formData, "affiliated_college_id");

  if (
    name.length < 2
    || !["college", "student_club", "nonprofit", "company", "other"].includes(organisationType)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail)
    || (website && !website.startsWith("https://"))
    || representativeName.length < 2
  ) {
    return { error: "Check the organisation name, type, official email, representative and HTTPS website." };
  }

  const { supabase } = await requireAuthenticatedUser("/onboarding/organiser");
  const { error } = await supabase.rpc("create_organisation_application", {
    p_name: name,
    p_organisation_type: organisationType,
    p_official_email: officialEmail,
    p_website_url: website || "",
    p_representative_name: representativeName,
    ...(affiliatedCollegeId ? { p_affiliated_college_id: affiliatedCollegeId } : {}),
  });

  if (error) {
    return { error: "We couldn’t save this application. Check the details and try again." };
  }

  redirect("/organiser/dashboard?application=created");
}
