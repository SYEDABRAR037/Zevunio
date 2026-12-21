"use server";

import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import type { Database } from "@/types/database.types";

export type OnboardingActionState = { error?: string; message?: string };

const organisationTypes = [
  "school_junior_college", "college", "university", "student_club", "technical_society", "cultural_society",
  "entrepreneurship_cell", "festival_committee", "developer_community", "startup", "company", "nonprofit",
  "research_organisation", "training_organisation", "independent_organiser", "other",
] as const;

function readText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(value: string) {
  return value || null;
}

function optionalInteger(value: string) {
  if (!value) return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : Number.NaN;
}

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function onboardingValues(formData: FormData) {
  const displayName = readText(formData, "display_name");
  const collegeId = readText(formData, "college_id");
  const courseId = readText(formData, "course_id");
  const branchId = readText(formData, "branch_id");
  const academicYear = optionalInteger(readText(formData, "academic_year"));
  const graduationYear = optionalInteger(readText(formData, "graduation_year"));
  const programmeDuration = optionalInteger(readText(formData, "programme_duration_years"));
  const customInstitutionName = readText(formData, "custom_institution_name");
  const customInstitutionType = readText(formData, "custom_institution_type");
  const customInstitutionState = readText(formData, "custom_institution_state");
  const customInstitutionCity = readText(formData, "custom_institution_city");
  const customInstitutionWebsite = readText(formData, "custom_institution_website");
  const customCourseName = readText(formData, "custom_course_name");
  const customSpecialisationName = readText(formData, "custom_specialisation_name");
  const interestIds = formData.getAll("interest_ids").filter((value): value is string => typeof value === "string");
  const customInterests = formData.getAll("custom_interests").filter((value): value is string => typeof value === "string");
  const opportunityTypeIds = formData.getAll("opportunity_type_ids").filter((value): value is string => typeof value === "string");
  const exploreEverything = formData.get("explore_everything") === "true";
  const customInstitution = Boolean(customInstitutionName);

  return {
    displayName, collegeId, courseId, branchId, academicYear, graduationYear, programmeDuration,
    customInstitutionName, customInstitutionType, customInstitutionState, customInstitutionCity,
    customInstitutionWebsite, customCourseName, customSpecialisationName, interestIds, customInterests,
    opportunityTypeIds, exploreEverything, customInstitution,
  };
}

function validOnboarding(values: ReturnType<typeof onboardingValues>, requireInterests: boolean) {
  const websiteValid = !values.customInstitutionWebsite || (() => {
    try { return new URL(values.customInstitutionWebsite).protocol === "https:"; } catch { return false; }
  })();
  return values.displayName.length >= 2 && values.displayName.length <= 100
    && Boolean(values.courseId) && uuid(values.courseId)
    && (!values.collegeId || uuid(values.collegeId))
    && (Boolean(values.collegeId) !== values.customInstitution)
    && (!values.branchId || uuid(values.branchId))
    && (values.academicYear === null || (Number.isInteger(values.academicYear) && values.academicYear >= 1 && values.academicYear <= 8))
    && Number.isInteger(values.graduationYear) && (values.graduationYear ?? 0) >= new Date().getFullYear() && (values.graduationYear ?? 0) <= new Date().getFullYear() + 8
    && (values.programmeDuration === null || (Number.isInteger(values.programmeDuration) && values.programmeDuration >= 1 && values.programmeDuration <= 8))
    && (!values.customInstitution || (values.customInstitutionName.length >= 3 && values.customInstitutionName.length <= 200
      && ["school", "junior_college", "college", "university", "institute", "other"].includes(values.customInstitutionType)
      && values.customInstitutionState.length >= 2 && values.customInstitutionCity.length >= 2 && values.customInstitutionCity.length <= 100 && websiteValid))
    && values.customCourseName.length <= 160 && values.customSpecialisationName.length <= 160
    && values.interestIds.length + values.customInterests.length <= 20 && values.customInterests.length <= 10
    && values.opportunityTypeIds.length <= 20 && values.interestIds.every(uuid) && values.opportunityTypeIds.every(uuid)
    && values.customInterests.every((value) => value.trim().length >= 2 && value.trim().length <= 80)
    && (!requireInterests || values.interestIds.length + values.customInterests.length > 0 || values.exploreEverything);
}

function onboardingArguments(values: ReturnType<typeof onboardingValues>, adultAttested: boolean) {
  return {
    p_display_name: values.displayName,
    p_college_id: values.collegeId || null,
    p_course_id: values.courseId || null,
    p_branch_id: values.branchId || null,
    p_academic_year: values.academicYear,
    p_graduation_year: values.graduationYear,
    p_programme_duration_years: values.programmeDuration,
    p_custom_course_name: optionalText(values.customCourseName),
    p_custom_specialisation_name: optionalText(values.customSpecialisationName),
    p_custom_institution_name: optionalText(values.customInstitutionName),
    p_custom_institution_type: optionalText(values.customInstitutionType),
    p_custom_institution_state: optionalText(values.customInstitutionState),
    p_custom_institution_city: optionalText(values.customInstitutionCity),
    p_custom_institution_website: optionalText(values.customInstitutionWebsite),
    // The legacy onboarding RPC limits its temporary write to twelve IDs.
    // The dedicated discovery RPC below atomically replaces it with all choices.
    p_interest_ids: values.interestIds.slice(0, 12),
    p_adult_pilot_attested: adultAttested,
  };
}

async function saveDiscoveryPreferences(
  supabase: Awaited<ReturnType<typeof requireAuthenticatedUser>>["supabase"],
  values: ReturnType<typeof onboardingValues>,
  requireInterest: boolean,
) {
  return supabase.rpc("save_student_discovery_preferences", {
    p_interest_ids: values.interestIds,
    p_custom_interests: values.customInterests,
    p_explore_everything: values.exploreEverything,
    p_opportunity_type_ids: values.opportunityTypeIds,
    p_require_interest: requireInterest,
  });
}

export async function saveStudentOnboardingAction(
  _previousState: OnboardingActionState,
  formData: FormData,
): Promise<OnboardingActionState> {
  const values = onboardingValues(formData);
  const adultPilotAttested = formData.get("adult_pilot_attested") === "on";
  if (!validOnboarding(values, true) || !adultPilotAttested) {
    return { error: "Review the required institution, course, completion year, interests and pilot terms before saving." };
  }
  const { supabase } = await requireAuthenticatedUser("/onboarding/student");
  const { error } = await supabase.rpc(
    "save_student_onboarding_v2",
    onboardingArguments(values, true) as unknown as Database["public"]["Functions"]["save_student_onboarding_v2"]["Args"],
  );
  if (error) return { error: "We couldn’t save these details. Check the selected institution, course, year and interests, then try again." };
  const { error: preferencesError } = await saveDiscoveryPreferences(supabase, values, true);
  if (preferencesError) return { error: "Your academic details were saved, but interest preferences could not be confirmed. Review them and retry." };
  redirect("/verification/status?onboarding=complete");
}

export async function saveStudentOnboardingDraftAction(formData: FormData): Promise<OnboardingActionState> {
  const values = onboardingValues(formData);
  if (!validOnboarding(values, false)) return { error: "Complete the required study details before continuing." };
  const { supabase } = await requireAuthenticatedUser("/onboarding/student");
  const argumentsWithoutAttestation = onboardingArguments(values, false);
  const { p_adult_pilot_attested: _adultAttestation, ...draftArguments } = argumentsWithoutAttestation;
  void _adultAttestation;
  const { error } = await supabase.rpc(
    "save_student_onboarding_draft_v2",
    draftArguments as unknown as Database["public"]["Functions"]["save_student_onboarding_draft_v2"]["Args"],
  );
  if (error) return { error: "We couldn’t save your progress. Check the selected institution and course, then retry." };
  const { error: preferencesError } = await saveDiscoveryPreferences(supabase, values, formData.get("require_interest") === "true");
  if (preferencesError) return { error: "We couldn’t save the interest preferences. Choose a listed interest or Explore Everything, then retry." };
  return { message: "Your progress is saved. You can return to this setup later." };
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
  const representativeRole = readText(formData, "representative_role");
  const description = readText(formData, "description");
  const state = readText(formData, "state");
  const city = readText(formData, "city");
  const affiliatedCollegeId = readText(formData, "affiliated_college_id");

  if (
    name.length < 2
    || !organisationTypes.includes(organisationType as typeof organisationTypes[number])
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail)
    || (website && !website.startsWith("https://"))
    || representativeName.length < 2 || representativeRole.length < 2 || representativeRole.length > 120
    || description.length > 2000 || state.length > 100 || city.length > 100
  ) {
    return { error: "Check the organisation name, type, official email, representative and HTTPS website." };
  }

  const { supabase } = await requireAuthenticatedUser("/onboarding/organiser");
  const { error } = await supabase.rpc("create_organisation_application_v2", {
    p_name: name,
    p_organisation_type: organisationType,
    p_official_email: officialEmail,
    p_website_url: website || "",
    p_representative_name: representativeName,
    p_representative_role: representativeRole,
    ...(affiliatedCollegeId ? { p_affiliated_college_id: affiliatedCollegeId } : {}),
    p_description: description,
    p_state: state ?? "",
    p_city: city ?? "",
  });

  if (error) return { error: "We couldn’t save this application. Check the details and try again." };
  redirect("/organiser/dashboard?application=created");
}
