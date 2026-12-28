import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OpportunityAuthoringForm, type OpportunityFormValues } from "@/features/organiser/opportunity-authoring-form";
import { requireOrganisationWorkspace } from "@/features/organiser/access";
import { getOrganiserOpportunityCatalog } from "@/features/organiser/queries";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verificationUploadsEnabled } from "@/features/verification/local-only";

export const metadata = { title: "Edit organisation opportunity" };
export const dynamic = "force-dynamic";

export default async function EditOrganiserOpportunityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ organisation?: string; saved?: string }> }) {
  const [{ id }, { organisation, saved }] = await Promise.all([params, searchParams]);
  const { supabase, workspace } = await requireOrganisationWorkspace(organisation, ["owner", "admin", "publisher", "editor"], `/organiser/opportunities/${id}/edit`);
  const { data: opportunity, error } = await supabase.from("opportunities").select("*").eq("id", id).eq("organisation_id", workspace.id).maybeSingle();
  if (error) throw new Error("Opportunity details could not be loaded.");
  if (!opportunity) notFound();
  if (!(["draft", "published", "rejected"] as const).includes(opportunity.status as "draft" | "published" | "rejected")) {
    redirect(`/organiser/opportunities?organisation=${workspace.id}`);
  }
  const [{ data: groups, error: groupError }, { data: interests, error: interestError }, { data: skills, error: skillError }] = await Promise.all([
    supabase.from("opportunity_eligibility_groups").select("id,criterion,operator,description").eq("opportunity_id", id),
    supabase.from("opportunity_interests").select("interest_id").eq("opportunity_id", id),
    supabase.from("opportunity_skills").select("skill_id").eq("opportunity_id", id),
  ]);
  if (groupError || interestError || skillError) throw new Error("Opportunity eligibility and discovery fields could not be loaded.");
  const groupIds = (groups ?? []).map(({ id: groupId }) => groupId);
  const { data: eligibilityValues, error: valuesError } = groupIds.length
    ? await supabase.from("opportunity_eligibility").select("group_id,education_level,academic_year,course_id,branch_id,college_id,state").in("group_id", groupIds)
    : { data: [], error: null };
  if (valuesError) throw new Error("Opportunity eligibility values could not be loaded.");
  const includeGroup = (criterion: string) => (groups ?? []).find((entry) => entry.criterion === criterion && entry.operator === "include");
  const valuesFor = (criterion: string) => {
    const group = includeGroup(criterion);
    return group ? (eligibilityValues ?? []).filter((value) => value.group_id === group.id) : [];
  };
  const academicValues = valuesFor("academic_year");
  const educationValues = valuesFor("education_level");
  const eligibleEducationLevels = [...new Set([...academicValues.map((value) => value.education_level), ...educationValues.map((value) => value.education_level)].filter((value): value is NonNullable<typeof value> => value !== null))];
  const eligibleYearsByLevel = academicValues.filter((value): value is typeof value & { education_level: NonNullable<typeof value.education_level>; academic_year: number } => Boolean(value.education_level && value.academic_year)).reduce<Record<string, number[]>>((result, value) => {
    result[value.education_level] = [...(result[value.education_level] ?? []), value.academic_year];
    return result;
  }, {});
  const eligibleCollegeIds = valuesFor("college").map((value) => value.college_id).filter((value): value is string => Boolean(value));
  const eligibleCourseIds = valuesFor("course").map((value) => value.course_id).filter((value): value is string => Boolean(value));
  const eligibleBranchIds = valuesFor("branch").map((value) => value.branch_id).filter((value): value is string => Boolean(value));
  const eligibleStates = valuesFor("state").map((value) => value.state).filter((value): value is string => Boolean(value));
  const eligibleCollegeQuery = eligibleCollegeIds.length
    ? await supabase.from("colleges").select("id,name,city,district,state").in("id", eligibleCollegeIds).eq("is_active", true)
    : { data: [], error: null };
  if (eligibleCollegeQuery.error) throw new Error("Eligibility institutions could not be loaded.");
  const custom = (groups ?? []).find((group) => group.criterion === "custom" && group.operator === "include");
  const hostInstitution = opportunity.host_institution_id
    ? await supabase.from("colleges").select("id,name,city,district,state").eq("id", opportunity.host_institution_id).maybeSingle()
    : { data: null, error: null };
  if (hostInstitution.error) throw new Error("The host institution reference could not be loaded.");
  let bannerUrl: string | null = null;
  if (opportunity.banner_path) {
    const { data: signedBanner, error: bannerError } = await createSupabaseAdminClient().storage.from("opportunity-banners").createSignedUrl(opportunity.banner_path, 60);
    if (bannerError) throw new Error("The private opportunity banner could not be opened for this organisation member.");
    bannerUrl = signedBanner.signedUrl;
  }
  const values: OpportunityFormValues = {
    id: opportunity.id,
    status: opportunity.status,
    title: opportunity.title,
    description: opportunity.description,
    category_id: opportunity.category_id,
    opportunity_type_id: opportunity.opportunity_type_id,
    host_name: opportunity.host_name,
    host_institution_id: opportunity.host_institution_id,
    registration_url: opportunity.registration_url,
    official_url: opportunity.official_url,
    source_url: opportunity.source_url,
    registration_deadline: opportunity.registration_deadline,
    registration_opens_at: opportunity.registration_opens_at,
    starts_at: opportunity.starts_at,
    ends_at: opportunity.ends_at,
    participation_format: opportunity.participation_format,
    state: opportunity.state,
    district: opportunity.district,
    city: opportunity.city,
    venue: opportunity.venue,
    registration_fee: opportunity.registration_fee,
    prize_information: opportunity.prize_information,
    participation_mode: opportunity.participation_mode,
    minimum_team_size: opportunity.minimum_team_size,
    maximum_team_size: opportunity.maximum_team_size,
    banner_present: Boolean(opportunity.banner_path),
    banner_url: bannerUrl,
    banner_alt_text: opportunity.banner_alt_text,
    eligibility_scope: (groups ?? []).length ? "restricted" : "unrestricted",
    eligible_education_levels: eligibleEducationLevels,
    eligible_years_by_level: eligibleYearsByLevel,
    eligible_course_ids: eligibleCourseIds,
    eligible_branch_ids: eligibleBranchIds,
    eligible_states: eligibleStates,
    eligible_colleges: eligibleCollegeQuery.data ?? [],
    custom_eligibility: custom?.description ?? "",
    interest_ids: (interests ?? []).map(({ interest_id }) => interest_id),
    skill_ids: (skills ?? []).map(({ skill_id }) => skill_id),
    host_institution: hostInstitution.data,
  };
  const catalog = await getOrganiserOpportunityCatalog(supabase);
  const canPublish = workspace.verificationStatus === "approved" && ["owner", "admin", "publisher"].includes(workspace.permission);
  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href={`/organiser/opportunities?organisation=${workspace.id}`}><ArrowLeft aria-hidden="true" className="size-4" />Opportunities</Link>
      <div className="my-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{workspace.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">{opportunity.status === "published" ? "Propose an update" : "Edit draft"}</h1><p className="mt-2 text-sm leading-6 text-slate-600">{opportunity.status === "published" ? "Published content stays live as-is until a reviewer approves the complete update." : "Drafts stay private to authorised organisation members."}</p></div>
      {saved === "1" && <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">Draft saved. Your details are restored here so you can continue editing or submit for independent review.</p>}
      <OpportunityAuthoringForm organisationId={workspace.id} values={values} {...catalog} canPublish={canPublish} mediaUploadsEnabled={verificationUploadsEnabled()} />
    </div>
  );
}
