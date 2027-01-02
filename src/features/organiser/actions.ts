"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { OpportunityPosterError, sanitizeOpportunityPoster } from "@/features/opportunities/poster-validation";
import { verificationUploadsEnabled } from "@/features/verification/local-only";
import { requireAuthenticatedUser } from "@/features/auth/server/access";
import { requireOrganisationWorkspace } from "@/features/organiser/access";
import type { Database, Json } from "@/types/database.types";

export type OrganiserActionState = { error?: string; message?: string; invitationUrl?: string };

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function httpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.includes(".")
      && !["localhost", "127.0.0.1", "0.0.0.0"].includes(url.hostname.toLowerCase())
      && !url.hostname.endsWith(".local") && !url.hostname.endsWith(".localhost");
  } catch { return false; }
}

function indiaDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function uuidList(formData: FormData, key: string) {
  return [...new Set(formData.getAll(key).filter((value): value is string => typeof value === "string" && isUuid(value)))];
}

async function opportunityPayload(supabase: SupabaseClient<Database>, formData: FormData, includeEligibility = true) {
  const deadline = indiaDate(field(formData, "registration_deadline"));
  const opensAt = field(formData, "registration_opens_at") ? indiaDate(field(formData, "registration_opens_at")) : null;
  const startsAt = field(formData, "starts_at") ? indiaDate(field(formData, "starts_at")) : null;
  const endsAt = field(formData, "ends_at") ? indiaDate(field(formData, "ends_at")) : null;
  const mode = field(formData, "participation_mode");
  const minSize = mode === "individual" ? null : Number(field(formData, "minimum_team_size"));
  const maxSize = mode === "individual" ? null : Number(field(formData, "maximum_team_size"));
  const fee = Number(field(formData, "registration_fee") || "0");
  const title = field(formData, "title");
  const description = field(formData, "description");
  const categoryId = field(formData, "category_id");
  const typeId = field(formData, "opportunity_type_id");
  const registrationUrl = field(formData, "registration_url");
  const officialUrl = field(formData, "official_url");
  const sourceUrl = field(formData, "source_url");
  const format = field(formData, "participation_format");
  const interestIds = uuidList(formData, "interest_ids");
  const skillIds = uuidList(formData, "skill_ids");

  if (title.length < 5 || title.length > 240 || description.length < 20 || description.length > 30000) return { error: "Add a title (5–240 characters) and description (20–30,000 characters)." };
  if (!isUuid(categoryId) || !isUuid(typeId)) return { error: "Choose an opportunity category and type." };
  if (!deadline || !httpsUrl(registrationUrl) || (officialUrl && !httpsUrl(officialUrl)) || (sourceUrl && !httpsUrl(sourceUrl))) return { error: "Use valid HTTPS links and a registration deadline in India time." };
  if (new Date(deadline).getTime() <= Date.now()) return { error: "The registration deadline must be in the future." };
  if (field(formData, "registration_opens_at") && !opensAt) return { error: "Enter a valid registration opening time." };
  if (field(formData, "starts_at") && !startsAt) return { error: "Enter a valid event start time." };
  if (field(formData, "ends_at") && !endsAt) return { error: "Enter a valid event end time." };
  if (opensAt && new Date(opensAt) >= new Date(deadline)) return { error: "Registration must open before its deadline." };
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) return { error: "Event end must follow its start." };
  if (!(format === "online" || format === "offline" || format === "hybrid") || !(mode === "individual" || mode === "team" || mode === "either")) return { error: "Choose a participation format and mode." };
  if (!Number.isFinite(fee) || fee < 0 || fee > 100000000) return { error: "Enter a non-negative fee." };
  if (mode !== "individual" && (!Number.isInteger(minSize) || !Number.isInteger(maxSize) || (minSize ?? 0) < 1 || (maxSize ?? 0) < (minSize ?? 0) || (maxSize ?? 101) > 100)) return { error: "Enter a valid minimum and maximum team size." };
  if (interestIds.length > 20 || skillIds.length > 20) return { error: "Choose no more than 20 interests and 20 suggested skills." };

  const eligibilityGroups: Json[] = [];
  if (includeEligibility && field(formData, "eligibility_scope") === "restricted") {
    const levels = [...new Set(formData.getAll("eligible_education_levels").filter((value): value is string => typeof value === "string" && value.length > 0))];
    const levelValues = new Set(["higher_secondary", "undergraduate", "postgraduate", "doctoral", "professional", "vocational", "integrated", "other"]);
    if (levels.some((level) => !levelValues.has(level)) || levels.length > 8) return { error: "Choose valid education levels." };
    const yearPairs = [...new Set(formData.getAll("eligible_academic_year_pairs").filter((value): value is string => typeof value === "string" && value.length > 0))].map((item) => {
      const [education_level, rawYear, ...rest] = item.split(":");
      const academic_year = Number(rawYear);
      return { education_level, academic_year, invalid: rest.length > 0 || !levelValues.has(education_level) || !Number.isInteger(academic_year) || academic_year < 1 || academic_year > 8 || (education_level === "higher_secondary" && academic_year > 2) };
    });
    if (yearPairs.some(({ invalid }) => invalid) || yearPairs.length > 0 && (levels.length === 0 || levels.some((level) => !yearPairs.some((pair) => pair.education_level === level)) || yearPairs.some((pair) => !levels.includes(pair.education_level)))) {
      return { error: "Choose at least one valid academic year for every selected education level, or clear the year selections." };
    }
    const courseIds = uuidList(formData, "eligible_course_ids");
    const branchIds = uuidList(formData, "eligible_branch_ids");
    const collegeIds = uuidList(formData, "eligible_college_ids");
    const states = [...new Set(formData.getAll("eligible_states").filter((value): value is string => typeof value === "string" && value.length > 0))];
    const custom = field(formData, "custom_eligibility");
    if (yearPairs.length) {
      eligibilityGroups.push({ criterion: "academic_year", operator: "include", values: yearPairs.map(({ education_level, academic_year }) => ({ academic_year, education_level })) });
    } else if (levels.length) {
      eligibilityGroups.push({ criterion: "education_level", operator: "include", values: levels.map((education_level) => ({ education_level })) });
    }
    if (courseIds.length > 30 || branchIds.length > 30 || collegeIds.length > 30 || states.length > 30) return { error: "Choose no more than 30 values for each eligibility condition." };
    if (courseIds.length) {
      if (courseIds.length !== new Set(formData.getAll("eligible_course_ids")).size) return { error: "Choose valid courses from the directory." };
      eligibilityGroups.push({ criterion: "course", operator: "include", values: courseIds.map((course_id) => ({ course_id })) });
    }
    if (branchIds.length) {
      if (!courseIds.length || branchIds.length !== new Set(formData.getAll("eligible_branch_ids")).size) return { error: "Choose branches linked to selected courses." };
      const { data: branches, error: branchError } = await supabase.from("academic_branches").select("id,course_id").in("id", branchIds);
      if (branchError || !branches || branches.length !== branchIds.length || branches.some((branch) => !branch.course_id || !courseIds.includes(branch.course_id))) return { error: "Choose branches linked to selected courses." };
      eligibilityGroups.push({ criterion: "branch", operator: "include", values: branchIds.map((branch_id) => ({ branch_id })) });
    }
    if (collegeIds.length) {
      if (collegeIds.length !== new Set(formData.getAll("eligible_college_ids")).size) return { error: "Choose valid institutions from the directory." };
      const { data: colleges, error: collegeError } = await supabase.from("colleges").select("id").in("id", collegeIds).eq("is_active", true);
      if (collegeError || !colleges || colleges.length !== collegeIds.length) return { error: "Choose active institutions from the directory." };
      eligibilityGroups.push({ criterion: "college", operator: "include", values: collegeIds.map((college_id) => ({ college_id })) });
    }
    if (states.length) {
      const { data: knownStates, error: stateError } = await supabase.from("indian_states").select("name").in("name", states);
      if (stateError || !knownStates || knownStates.length !== states.length) return { error: "Choose valid Indian state or union territory values." };
      eligibilityGroups.push({ criterion: "state", operator: "include", values: states.map((state) => ({ state })) });
    }
    if (custom) {
      if (custom.length < 3 || custom.length > 500) return { error: "Additional eligibility notes must be 3–500 characters." };
      eligibilityGroups.push({ criterion: "custom", operator: "include", description: custom });
    }
    if (!eligibilityGroups.length) return { error: "Choose at least one eligibility condition, or select unrestricted." };
  } else if (field(formData, "eligibility_scope") !== "unrestricted" && includeEligibility) {
    return { error: "Select unrestricted eligibility or add a condition." };
  }

  return {
    payload: {
      title, description, category_id: categoryId, opportunity_type_id: typeId,
      registration_url: registrationUrl, official_url: officialUrl || null, source_url: sourceUrl || null,
      registration_deadline: deadline, registration_opens_at: opensAt, starts_at: startsAt, ends_at: endsAt,
      participation_format: format, state: field(formData, "state") || null, district: field(formData, "district") || null,
      city: field(formData, "city") || null, venue: field(formData, "venue") || null,
      host_name: field(formData, "host_name") || null,
      host_institution_id: isUuid(field(formData, "host_institution_id")) ? field(formData, "host_institution_id") : null,
      registration_fee: fee, currency_code: "INR", prize_information: field(formData, "prize_information") || null,
      participation_mode: mode, minimum_team_size: minSize, maximum_team_size: maxSize,
      eligibility_groups: eligibilityGroups, interest_ids: interestIds, skill_ids: skillIds,
    },
  };
}

export async function updateOrganisationProfileAction(_previous: OrganiserActionState, formData: FormData): Promise<OrganiserActionState> {
  const organisationId = field(formData, "organisation_id");
  if (!isUuid(organisationId)) return { error: "Select an organisation to update." };
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin"], "/organiser/organisation");
  const name = field(formData, "name");
  const website = field(formData, "website_url");
  const description = field(formData, "description");
  if (name.length < 2 || name.length > 200 || (website && !httpsUrl(website)) || description.length > 2000) return { error: "Check the name, HTTPS website and description length." };
  const { error } = await supabase.rpc("update_organisation_profile", {
    p_organisation_id: organisationId, p_name: name, p_website_url: website,
    p_description: description, p_state: field(formData, "state"), p_city: field(formData, "city"),
  });
  if (error) return { error: "Organisation profile could not be saved. Please retry." };
  revalidatePath("/organiser");
  return { message: "Organisation profile saved." };
}

export async function saveOrganiserOpportunityAction(_previous: OrganiserActionState, formData: FormData): Promise<OrganiserActionState> {
  const organisationId = field(formData, "organisation_id");
  const opportunityId = field(formData, "opportunity_id");
  if (!isUuid(organisationId) || (opportunityId && !isUuid(opportunityId))) return { error: "Select a valid organisation and listing." };
  const { supabase, workspace } = await requireOrganisationWorkspace(organisationId, ["owner", "admin", "publisher", "editor"], "/organiser/opportunities/new");
  const intent = field(formData, "intent");
  const isRevision = intent === "revision";
  const built = await opportunityPayload(supabase, formData, !isRevision);
  if ("error" in built) return { error: built.error };
  const posterEntry = formData.get("banner_file");
  const hasPoster = posterEntry !== null && typeof posterEntry !== "string" && posterEntry.size > 0;
  const removePoster = field(formData, "remove_banner") === "1";
  const bannerAltText = field(formData, "banner_alt_text");
  if (isRevision && (hasPoster || removePoster)) return { error: "Banner changes to a published opportunity are unavailable until the revision review supports media." };
  if ((hasPoster || removePoster) && !verificationUploadsEnabled()) return { error: "Opportunity image uploads are available only in the local development environment." };
  if (hasPoster && (bannerAltText.length < 5 || bannerAltText.length > 200)) return { error: "Add accessible banner alternative text (5–200 characters)." };
  let posterBytes: Buffer | null = null;
  if (hasPoster && posterEntry && typeof posterEntry !== "string") {
    try {
      posterBytes = await sanitizeOpportunityPoster(new Uint8Array(await posterEntry.arrayBuffer()));
    } catch (error) {
      return { error: error instanceof OpportunityPosterError ? error.message : "The banner could not be validated." };
    }
  }
  if (isRevision) {
    if (!opportunityId) return { error: "A published opportunity is required for a revision." };
    const revisionContent = Object.fromEntries(Object.entries(built.payload).filter(([key]) => !["eligibility_groups", "interest_ids", "skill_ids"].includes(key))) as Json;
    const { error } = await supabase.rpc("propose_opportunity_revision", { p_opportunity_id: opportunityId, p_content: revisionContent });
    if (error) return { error: "This listing could not be submitted as a revision. It may already have a pending review." };
    revalidatePath("/organiser/opportunities");
    revalidatePath("/admin/organiser-opportunities");
    redirect("/organiser/opportunities?revisionSubmitted=1");
  }
  const submitForReview = intent === "publish";
  if (submitForReview && workspace.verificationStatus !== "approved") return { error: "Only a currently approved organisation can submit a listing for review. Save a draft while verification is pending." };
  if (submitForReview && !["owner", "admin", "publisher"].includes(workspace.permission)) return { error: "Your organisation permission allows drafts, but not publication review submissions." };
  if (submitForReview) {
    try {
      const registrationUrl = new URL(String(built.payload.registration_url));
      if (registrationUrl.hostname.toLowerCase().endsWith(".invalid")) return { error: "Synthetic .invalid registration links cannot be submitted for publication." };
    } catch { return { error: "Enter a valid HTTPS registration destination." }; }
  }
  const mediaChanged = Boolean(posterBytes || removePoster);
  let uploadedBannerPath: string | null = null;
  let admin: ReturnType<typeof createSupabaseAdminClient> | null = null;
  if (posterBytes) {
    uploadedBannerPath = `${organisationId}/${randomUUID()}.webp`;
    admin = createSupabaseAdminClient();
    const { error: uploadError } = await admin.storage.from("opportunity-banners").upload(uploadedBannerPath, posterBytes, {
      contentType: "image/webp", upsert: false, cacheControl: "3600",
    });
    if (uploadError) return { error: "The banner upload failed. Please retry or save without a banner." };
  }
  const mustSaveDraftFirst = mediaChanged;
  const firstWrite = submitForReview && !mustSaveDraftFirst
    ? await supabase.rpc("submit_organiser_opportunity_for_review", {
      p_organisation_id: organisationId, ...(opportunityId ? { p_opportunity_id: opportunityId } : {}), p_payload: built.payload,
    })
    : await supabase.rpc("save_organiser_opportunity_draft_v2", {
      p_organisation_id: organisationId, ...(opportunityId ? { p_opportunity_id: opportunityId } : {}), p_payload: built.payload,
    });
  if (firstWrite.error || !firstWrite.data) {
    if (uploadedBannerPath && admin) await admin.storage.from("opportunity-banners").remove([uploadedBannerPath]);
    return { error: "The opportunity could not be saved. Review the required fields and try again." };
  }
  const data = firstWrite.data;
  if (mediaChanged) {
    const { data: oldBannerPath, error: attachError } = await supabase.rpc("attach_organiser_opportunity_banner", {
      p_opportunity_id: data,
      p_banner_path: uploadedBannerPath ?? "",
      p_alt_text: uploadedBannerPath ? bannerAltText : "",
    });
    if (attachError) {
      if (uploadedBannerPath && admin) await admin.storage.from("opportunity-banners").remove([uploadedBannerPath]);
      return { error: "The draft was saved, but its banner could not be attached. The previous banner remains in place." };
    }
    if (oldBannerPath && oldBannerPath !== uploadedBannerPath) {
      admin ??= createSupabaseAdminClient();
      const { error: cleanupError } = await admin.storage.from("opportunity-banners").remove([oldBannerPath]);
      if (cleanupError) return { error: "The banner changed, but the previous image could not be removed. Contact a Zevunio administrator for cleanup." };
    }
  }
  if (submitForReview && mustSaveDraftFirst) {
    const { error } = await supabase.rpc("submit_organiser_opportunity_for_review", {
      p_organisation_id: organisationId, p_opportunity_id: data, p_payload: built.payload,
    });
    if (error) return { error: "The draft and banner were saved, but the listing could not be submitted for review. You can retry from the draft." };
  }
  revalidatePath("/organiser/opportunities");
  revalidatePath("/admin/organiser-opportunities");
  revalidatePath("/dashboard");
  revalidatePath("/explore");
  if (submitForReview) redirect("/organiser/opportunities?submitted=1");
  redirect(`/organiser/opportunities/${data}/edit?organisation=${encodeURIComponent(organisationId)}&saved=1`);
}

export async function cancelOrganiserOpportunityAction(formData: FormData) {
  const organisationId = field(formData, "organisation_id");
  const opportunityId = field(formData, "opportunity_id");
  if (!isUuid(organisationId) || !isUuid(opportunityId)) redirect("/organiser/opportunities?error=invalid");
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin", "publisher"], "/organiser/opportunities");
  const { error } = await supabase.rpc("organiser_cancel_opportunity", { p_opportunity_id: opportunityId });
  if (error) redirect("/organiser/opportunities?error=cancel");
  revalidatePath("/organiser/opportunities");
  revalidatePath("/explore");
  redirect("/organiser/opportunities?cancelled=1");
}

export async function withdrawOrganiserOpportunityAction(formData: FormData) {
  const organisationId = field(formData, "organisation_id");
  const opportunityId = field(formData, "opportunity_id");
  if (!isUuid(organisationId) || !isUuid(opportunityId)) redirect("/organiser/opportunities?error=invalid");
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin", "publisher", "editor"], "/organiser/opportunities");
  const { error } = await supabase.rpc("withdraw_organiser_opportunity_submission", { p_opportunity_id: opportunityId });
  if (error) redirect("/organiser/opportunities?error=withdraw");
  revalidatePath("/organiser/opportunities");
  revalidatePath("/admin/organiser-opportunities");
  redirect("/organiser/opportunities?withdrawn=1");
}

export async function archiveOrganiserOpportunityAction(formData: FormData) {
  const organisationId = field(formData, "organisation_id");
  const opportunityId = field(formData, "opportunity_id");
  if (!isUuid(organisationId) || !isUuid(opportunityId)) redirect("/organiser/opportunities?error=invalid");
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin", "publisher"], "/organiser/opportunities");
  const { error } = await supabase.rpc("archive_organiser_opportunity", { p_opportunity_id: opportunityId });
  if (error) redirect("/organiser/opportunities?error=archive");
  revalidatePath("/organiser/opportunities");
  revalidatePath("/explore");
  redirect("/organiser/opportunities?archived=1");
}

export async function duplicateOrganiserOpportunityAction(formData: FormData) {
  const organisationId = field(formData, "organisation_id");
  const opportunityId = field(formData, "opportunity_id");
  if (!isUuid(organisationId) || !isUuid(opportunityId)) redirect("/organiser/opportunities?error=invalid");
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin", "publisher", "editor"], "/organiser/opportunities");
  const { data, error } = await supabase.rpc("duplicate_organiser_opportunity", { p_organisation_id: organisationId, p_source_id: opportunityId });
  if (error || !data) redirect("/organiser/opportunities?error=duplicate");
  revalidatePath("/organiser/opportunities");
  redirect(`/organiser/opportunities/${data}/edit?organisation=${organisationId}&duplicated=1`);
}

export async function createOrganisationInvitationAction(_previous: OrganiserActionState, formData: FormData): Promise<OrganiserActionState> {
  const organisationId = field(formData, "organisation_id");
  const email = field(formData, "email").toLowerCase();
  const permission = field(formData, "permission");
  if (!isUuid(organisationId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["admin", "publisher", "editor", "viewer"].includes(permission)) return { error: "Enter a valid email and organisation permission." };
  const { supabase, workspace } = await requireOrganisationWorkspace(organisationId, ["owner", "admin"], "/organiser/team");
  const { data, error } = await supabase.rpc("create_organisation_invitation", {
    p_organisation_id: organisationId,
    p_email: email,
    p_permission: permission as "admin" | "publisher" | "editor" | "viewer",
  });
  const invite = data?.[0];
  if (error || !invite?.invitation_token) return { error: "Invitation could not be created. Check for an existing member or invitation." };
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (!appOrigin) return { error: "The trusted application URL is not configured." };
  let url: URL;
  try { url = new URL("/organiser/invitations/accept", appOrigin); } catch { return { error: "The trusted application URL is invalid." }; }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) return { error: "The trusted application origin must use HTTPS." };
  const invitationUrl = `${url.origin}${url.pathname}#token=${encodeURIComponent(invite.invitation_token)}`;
  let mailpitSent = false;
  const configuredMailpit = process.env.ZEVUNIO_LOCAL_MAILPIT_URL;
  const qaMailpitPorts: Record<string, string> = { phase41: "56324", phase81: "57324", phase9e1: "58324" };
  const expectedMailpitPort = process.env.ZEVUNIO_QA_MODE === "1"
    ? (Object.hasOwn(qaMailpitPorts, process.env.ZEVUNIO_QA_PROFILE ?? "phase41") ? qaMailpitPorts[process.env.ZEVUNIO_QA_PROFILE ?? "phase41"] : null)
    : "54324";
  if (configuredMailpit && (process.env.NODE_ENV === "development" || process.env.ZEVUNIO_QA_MODE === "1")) {
    try {
      const mailpit = new URL(configuredMailpit);
      const localHost = ["127.0.0.1", "localhost", "[::1]"].includes(mailpit.hostname);
      if (mailpit.protocol === "http:" && localHost && !mailpit.username && !mailpit.password
        && mailpit.port === expectedMailpitPort && mailpit.pathname === "/" && !mailpit.search && !mailpit.hash) {
        const response = await fetch(new URL("/api/v1/send", mailpit), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            From: { Email: "no-reply@zevunio.local", Name: "Zevunio local" },
            To: [{ Email: email }],
            Subject: `Invitation to ${workspace.name}`,
            Text: `You have been invited to join ${workspace.name} on Zevunio with the ${permission} permission. This single-use invitation expires in seven days. Accept it here: ${invitationUrl}`,
          }),
          signal: AbortSignal.timeout(2500),
          cache: "no-store",
        });
        mailpitSent = response.ok;
      }
    } catch {
      // Keep the secure copyable invitation link available if local Mailpit is stopped.
    }
  }
  return {
    message: mailpitSent
      ? `A local test invitation for ${email} was sent to Mailpit. It expires in seven days.`
      : `Invitation link created for ${email}. Share it privately; it expires in seven days. Local Mailpit delivery is unavailable.`,
    invitationUrl,
  };
}

export async function revokeOrganisationInvitationAction(formData: FormData) {
  const organisationId = field(formData, "organisation_id");
  const invitationId = field(formData, "invitation_id");
  if (!isUuid(organisationId) || !isUuid(invitationId)) redirect("/organiser/team?error=invalid");
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin"], "/organiser/team");
  const { error } = await supabase.rpc("revoke_organisation_invitation", { p_invitation_id: invitationId });
  if (error) redirect("/organiser/team?error=revoke");
  revalidatePath("/organiser/team");
  redirect("/organiser/team?revoked=1");
}

export async function removeOrganisationMemberAction(formData: FormData) {
  const organisationId = field(formData, "organisation_id");
  const userId = field(formData, "user_id");
  if (!isUuid(organisationId) || !isUuid(userId)) redirect("/organiser/team?error=invalid");
  const { supabase } = await requireOrganisationWorkspace(organisationId, ["owner", "admin"], "/organiser/team");
  const { error } = await supabase.rpc("remove_organisation_member", { p_organisation_id: organisationId, p_user_id: userId });
  if (error) redirect("/organiser/team?error=remove");
  revalidatePath("/organiser/team");
  redirect("/organiser/team?removed=1");
}

export async function acceptOrganisationInvitationAction(_previous: OrganiserActionState, formData: FormData): Promise<OrganiserActionState> {
  const token = field(formData, "token");
  if (!/^[a-f0-9]{64}$/.test(token)) return { error: "This invitation link is invalid." };
  const { supabase } = await requireAuthenticatedUser("/organiser/invitations/accept");
  const { data, error } = await supabase.rpc("accept_organisation_invitation", { p_token: token });
  if (error || !data) return { error: "This invitation is expired, already used, or belongs to another confirmed email." };
  revalidatePath("/organiser/dashboard");
  return { message: "Invitation accepted." };
}

export async function reviewOpportunityRevisionAction(formData: FormData) {
  const revisionId = field(formData, "revision_id");
  const decision = field(formData, "decision");
  const feedback = field(formData, "feedback");
  if (!isUuid(revisionId) || !["approve", "request_changes", "reject"].includes(decision)
      || feedback.length > 2000 || (decision !== "approve" && feedback.length < 8)) redirect("/admin/organiser-opportunities?error=invalid");
  const { supabase } = await requireAuthenticatedUser("/admin/organiser-opportunities");
  const { data: roles, error: roleError } = await supabase.from("user_roles").select("role");
  if (roleError || !roles?.some(({ role }) => role === "moderator" || role === "administrator")) redirect("/dashboard");
  const { error } = await supabase.rpc("review_opportunity_revision_decision", { p_revision_id: revisionId, p_decision: decision, ...(feedback ? { p_feedback: feedback } : {}) });
  if (error) redirect("/admin/organiser-opportunities?error=review");
  revalidatePath("/admin/organiser-opportunities");
  revalidatePath("/organiser/opportunities");
  redirect("/admin/organiser-opportunities?reviewed=1");
}

export async function reviewOrganiserOpportunityAction(formData: FormData) {
  const opportunityId = field(formData, "opportunity_id");
  const decision = field(formData, "decision");
  const feedback = field(formData, "feedback");
  if (!isUuid(opportunityId) || !["approve", "request_changes", "reject"].includes(decision)
      || feedback.length > 2000 || (decision !== "approve" && feedback.length < 8)) redirect("/admin/organiser-opportunities?error=invalid");
  const { supabase } = await requireAuthenticatedUser("/admin/organiser-opportunities");
  const { data: roles, error: roleError } = await supabase.from("user_roles").select("role");
  if (roleError || !roles?.some(({ role }) => role === "moderator" || role === "administrator")) redirect("/dashboard");
  const { error } = await supabase.rpc("review_organiser_opportunity_decision", {
    p_opportunity_id: opportunityId, p_decision: decision, ...(feedback ? { p_feedback: feedback } : {}),
  });
  if (error) redirect("/admin/organiser-opportunities?error=review");
  revalidatePath("/admin/organiser-opportunities");
  revalidatePath("/organiser/opportunities");
  revalidatePath("/explore");
  redirect("/admin/organiser-opportunities?reviewed=1");
}
