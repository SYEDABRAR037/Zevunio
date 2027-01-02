"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdministrator, requireStudentUser } from "@/features/auth/server/access";
import { getTrustedSiteOrigin } from "@/lib/auth/redirects";

type RpcResult = { data: unknown; error: { message: string } | null };
type RpcClient = { rpc(name: string, args: Record<string, unknown>): Promise<RpcResult> };
const invoke = (client: unknown, name: string, args: Record<string, unknown>) => (client as RpcClient).rpc(name, args);
const value = (form: FormData, key: string) => { const raw = form.get(key); return typeof raw === "string" ? raw.trim() : ""; };
const uuid = z.string().uuid();
const membership = (form: FormData) => uuid.safeParse(value(form, "membership_id"));
function go(path: string, message: string): never { redirect(`${path}?notice=${encodeURIComponent(message)}`); }
function changed(paths: string[]) { for (const path of paths) revalidatePath(path); }

export async function requestAmbassadorCertificateAction(form: FormData) {
  const member = membership(form); const type = z.enum(["appointment", "participation", "completion", "achievement", "leadership"]).safeParse(value(form, "certificate_type"));
  const awardValue = value(form, "achievement_award_id"); const completionValue = value(form, "completion_review_id");
  if (!member.success || !type.success || (awardValue && !uuid.safeParse(awardValue).success) || (completionValue && !uuid.safeParse(completionValue).success)) go("/ambassadors/certificates", "Choose a valid certificate request.");
  const { supabase } = await requireStudentUser("/ambassadors/certificates");
  const result = await invoke(supabase, "request_campus_ambassador_certificate", { p_membership: member.data, p_type: type.data, p_award: awardValue || null, p_completion: completionValue || null });
  if (result.error || typeof result.data !== "string") go(`/ambassadors/certificates?membership=${member.data}`, "The request was not accepted. Check current programme eligibility and try again.");
  changed(["/ambassadors/certificates", "/admin/ambassadors/recognition"]);
  go(`/ambassadors/certificates?membership=${member.data}`, "Certificate request sent for administrator review.");
}

export async function submitCertificateAppealAction(form: FormData) {
  const cert = uuid.safeParse(value(form, "certificate_id")); const category = z.enum(["incorrect_name", "wrong_programme", "eligibility", "revoked_recognition", "duplicate_or_missing", "other"]).safeParse(value(form, "category"));
  const message = z.string().trim().min(20).max(2000).safeParse(value(form, "message")); const member = membership(form);
  if (!cert.success || !category.success || !message.success || !member.success) go("/ambassadors/certificates", "Enter a valid correction or appeal request.");
  const { supabase } = await requireStudentUser("/ambassadors/certificates");
  const result = await invoke(supabase, "submit_campus_ambassador_certificate_appeal", { p_certificate: cert.data, p_category: category.data, p_message: message.data });
  if (result.error) go(`/ambassadors/certificates?membership=${member.data}`, "The appeal could not be submitted. Check for an existing open review and try again.");
  changed(["/ambassadors/certificates", "/admin/ambassadors/recognition"]);
  go(`/ambassadors/certificates?membership=${member.data}`, "Your correction request was recorded for review.");
}

export async function setAmbassadorLeaderboardConsentAction(form: FormData) {
  const member = membership(form); const alias = z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9 _.-]{2,39}$/).safeParse(value(form, "public_alias"));
  const optedIn = value(form, "opted_in") === "true";
  if (!member.success || optedIn && !alias.success) go("/ambassadors/leaderboard", "Choose an alias before opting in.");
  const { supabase } = await requireStudentUser("/ambassadors/leaderboard");
  const result = await invoke(supabase, "set_my_campus_ambassador_leaderboard_consent", { p_membership: member.data, p_opted_in: optedIn, p_alias: optedIn && alias.success ? alias.data : null, p_show_campus: optedIn && value(form, "show_campus") === "true" });
  if (result.error || result.data !== true) go(`/ambassadors/leaderboard?membership=${member.data}`, "Leaderboard consent could not be updated.");
  changed(["/ambassadors/leaderboard"]);
  go(`/ambassadors/leaderboard?membership=${member.data}`, optedIn ? "Leaderboard opt-in saved." : "You have opted out. Your alias is no longer included in current results.");
}

export async function requestAmbassadorCompletionAction(form: FormData) {
  const member = membership(form); if (!member.success) go("/ambassadors/achievements", "Choose a valid membership.");
  const { supabase } = await requireStudentUser("/ambassadors/achievements");
  const result = await invoke(supabase, "request_campus_ambassador_completion_review", { p_membership: member.data });
  if (result.error) go(`/ambassadors/achievements?membership=${member.data}`, "Completion review is unavailable. Check the activity threshold and current eligibility.");
  changed(["/ambassadors/achievements", "/admin/ambassadors/recognition"]);
  go(`/ambassadors/achievements?membership=${member.data}`, "Programme completion submitted for administrator review.");
}

export async function savePartnershipDraftAction(form: FormData) {
  const member = membership(form); const proposalValue = value(form, "proposal_id"); const keyValue = value(form, "idempotency_key");
  const category = z.enum(["student_club", "technical_society", "entrepreneurship_cell", "placement_awareness", "college_fest", "hackathon", "opportunity_workshop", "campus_launch"]).safeParse(value(form, "category"));
  const name = z.string().trim().min(2).max(160).safeParse(value(form, "organisation_name")); const objective = z.string().trim().min(20).max(2000).safeParse(value(form, "objective"));
  const activities = z.string().trim().min(20).max(3000).safeParse(value(form, "activities")); const summary = z.string().trim().max(3000).safeParse(value(form, "summary"));
  const monthValue = value(form, "expected_month"); const expectedValue = value(form, "expected_participation"); const websiteValue = value(form, "website");
  let website: string | null = null;
  if (websiteValue) { try { const parsed = new URL(websiteValue); if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(); website = parsed.toString(); } catch { go("/ambassadors/partnerships", "Use a valid HTTPS public organisation website, or leave it blank."); } }
  if (!member.success || !category.success || !name.success || !objective.success || !activities.success || !summary.success || proposalValue && !uuid.safeParse(proposalValue).success || !uuid.safeParse(keyValue).success || monthValue && !/^\d{4}-\d{2}-\d{2}$/.test(monthValue) || expectedValue && !/^\d{1,6}$/.test(expectedValue)) go("/ambassadors/partnerships", "Complete the required proposal fields with valid values.");
  const { supabase } = await requireStudentUser("/ambassadors/partnerships");
  const result = await invoke(supabase, "save_campus_ambassador_partnership_draft", { p_membership: member.data, p_id: proposalValue || null, p_key: keyValue, p_category: category.data, p_organisation: name.data, p_objective: objective.data, p_activities: activities.data, p_month: monthValue || null, p_expected: expectedValue ? Number(expectedValue) : null, p_website: website, p_summary: summary.data });
  if (result.error || typeof result.data !== "string") go(`/ambassadors/partnerships?membership=${member.data}`, "The private proposal draft could not be saved.");
  changed(["/ambassadors/partnerships"]);
  go(`/ambassadors/partnerships?membership=${member.data}&proposal=${result.data}`, "Draft saved privately. Submission is a separate review step.");
}

export async function submitPartnershipProposalAction(form: FormData) {
  const id = uuid.safeParse(value(form, "proposal_id")); const member = membership(form); if (!id.success || !member.success) go("/ambassadors/partnerships", "Choose a saved proposal draft.");
  const { supabase } = await requireStudentUser("/ambassadors/partnerships"); const result = await invoke(supabase, "submit_campus_ambassador_partnership", { p_proposal: id.data });
  if (result.error || result.data !== true) go(`/ambassadors/partnerships?membership=${member.data}`, "The proposal was not submitted. Check current scoped permissions and status.");
  changed(["/ambassadors/partnerships", "/admin/ambassadors/recognition"]); go(`/ambassadors/partnerships?membership=${member.data}`, "Proposal submitted for administrator review. Approval alone is not a formal partnership.");
}

export async function withdrawPartnershipProposalAction(form: FormData) {
  const id = uuid.safeParse(value(form, "proposal_id")); const member = membership(form); if (!id.success || !member.success) go("/ambassadors/partnerships", "Choose a valid proposal.");
  const { supabase } = await requireStudentUser("/ambassadors/partnerships"); const result = await invoke(supabase, "withdraw_campus_ambassador_partnership", { p_proposal: id.data });
  if (result.error || result.data !== true) go(`/ambassadors/partnerships?membership=${member.data}`, "Only an editable or review-pending proposal can be withdrawn.");
  changed(["/ambassadors/partnerships"]); go(`/ambassadors/partnerships?membership=${member.data}`, "Proposal withdrawn.");
}

export async function adminRecognitionDecisionAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const kind = value(form, "kind"); const id = uuid.safeParse(value(form, "record_id"));
  const decision = value(form, "decision"); const reason = z.string().trim().min(8).max(2000).safeParse(value(form, "reason")); const feedback = z.string().trim().min(8).max(2000).safeParse(value(form, "feedback"));
  if (!id.success || !reason.success) go(path, "Enter a valid record and review reason.");
  const { supabase } = await requireAdministrator(path); let result: RpcResult;
  if (kind === "certificate") result = await invoke(supabase, "admin_review_campus_ambassador_certificate", { p_certificate: id.data, p_decision: decision, p_reason: reason.data, p_corrected_name: value(form, "corrected_name") || null });
  else if (kind === "completion" && feedback.success) result = await invoke(supabase, "admin_decide_campus_ambassador_completion", { p_review: id.data, p_decision: decision, p_feedback: feedback.data, p_internal_note: value(form, "internal_note") || null });
  else if (kind === "appeal" && feedback.success) result = await invoke(supabase, "admin_review_campus_ambassador_appeal", { p_appeal: id.data, p_status: decision, p_feedback: feedback.data, p_internal_note: value(form, "internal_note") || null });
  else if (kind === "partnership" && feedback.success) result = await invoke(supabase, "admin_decide_campus_ambassador_partnership", { p_proposal: id.data, p_decision: decision, p_feedback: feedback.data, p_internal_note: value(form, "internal_note") || null });
  else go(path, "Choose a supported review decision and provide member-facing feedback.");
  if (result.error || result.data !== true) go(path, "The review was not saved. Reload the current queue before trying again.");
  changed([path, "/ambassadors/achievements", "/ambassadors/certificates", "/ambassadors/partnerships"]); go(path, "Review decision recorded with its private audit history.");
}

export async function adminRevokeRecognitionAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const id = uuid.safeParse(value(form, "record_id")); const kind = value(form, "kind"); const reason = z.string().trim().min(8).max(2000).safeParse(value(form, "reason"));
  if (!id.success || !reason.success) go(path, "Enter a valid record and reason.");
  const { supabase } = await requireAdministrator(path); let result: RpcResult;
  if (kind === "certificate") result = await invoke(supabase, "admin_revoke_campus_ambassador_certificate", { p_certificate: id.data, p_reason: reason.data });
  else if (kind === "achievement") result = await invoke(supabase, "admin_revoke_campus_ambassador_achievement", { p_award: id.data, p_reason: reason.data });
  else if (kind === "resource") result = await invoke(supabase, "admin_revoke_campus_ambassador_resource", { p_resource: id.data, p_reason: reason.data });
  else go(path, "Choose a supported recognition record.");
  if (result.error || result.data !== true) go(path, "The record could not be revoked.");
  changed([path, "/ambassadors/achievements", "/ambassadors/certificates", "/ambassadors/resources"]); go(path, "The record was revoked and its history retained.");
}

export async function adminSupersedeCertificateAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const id = uuid.safeParse(value(form, "certificate_id")); const name = z.string().trim().min(2).max(100).safeParse(value(form, "corrected_name")); const reason = z.string().trim().min(8).max(2000).safeParse(value(form, "reason"));
  if (!id.success || !name.success || !reason.success) go(path, "Enter a corrected display name and a review reason.");
  const { supabase } = await requireAdministrator(path); const result = await invoke(supabase, "admin_supersede_campus_ambassador_certificate", { p_certificate: id.data, p_corrected_name: name.data, p_reason: reason.data });
  if (result.error) go(path, "The certificate could not be superseded.");
  changed([path, "/ambassadors/certificates"]); go(path, "The old certificate was superseded and a corrected copy entered review.");
}

export async function adminApproveMarketingResourceAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const id = uuid.safeParse(value(form, "resource_id"));
  const category = z.enum(["logo", "brand_guidelines", "instagram_post", "instagram_story", "reel_brief", "linkedin_caption", "campus_poster", "qr_poster", "presentation", "onboarding_guide", "opportunity_awareness", "disclosure_guidance", "general"]).safeParse(value(form, "category"));
  const description = z.string().trim().max(2000).safeParse(value(form, "description")); const provenance = z.string().trim().min(8).max(1000).safeParse(value(form, "provenance"));
  const rights = z.string().trim().min(8).max(1000).safeParse(value(form, "rights")); const instructions = z.string().trim().min(8).max(2000).safeParse(value(form, "instructions"));
  const accessibility = z.string().trim().max(1000).safeParse(value(form, "accessibility_text")); const reason = z.string().trim().min(8).max(1000).safeParse(value(form, "reason"));
  const effective = z.string().datetime({ offset: true }).safeParse(value(form, "effective_at")); const expiresValue = value(form, "expires_at"); const expires = expiresValue ? z.string().datetime({ offset: true }).safeParse(expiresValue) : null;
  if (!id.success || !category.success || !description.success || !provenance.success || !rights.success || !instructions.success || !accessibility.success || !reason.success || !effective.success || expires && !expires.success) go(path, "Provide complete approval, rights, provenance, and validity details.");
  const { supabase } = await requireAdministrator(path); const result = await invoke(supabase, "admin_approve_campus_ambassador_resource", { p_resource: id.data, p_category: category.data, p_description: description.data, p_provenance: provenance.data, p_rights: rights.data, p_instructions: instructions.data, p_accessibility: accessibility.data || null, p_effective_at: effective.data, p_expires_at: expires?.success ? expires.data : null, p_reason: reason.data });
  if (result.error || result.data !== true) go(path, "The campaign resource was not approved.");
  changed([path, "/admin/ambassadors/campaigns/resources", "/ambassadors/resources"]); go(path, "Resource approved with versioned rights and provenance history.");
}

export async function adminCreateCompletionPolicyAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const versionValue = value(form, "version"); const minValue = value(form, "minimum_approved_tasks");
  const version = z.coerce.number().int().positive().safeParse(versionValue); const minimum = z.coerce.number().int().min(0).max(1000).safeParse(minValue);
  const effective = z.string().datetime({ offset: true }).safeParse(value(form, "effective_at")); const expiresValue = value(form, "expires_at"); const expires = expiresValue ? z.string().datetime({ offset: true }).safeParse(expiresValue) : null; const reason = z.string().trim().min(8).max(1000).safeParse(value(form, "reason"));
  if (!version.success || !minimum.success || !effective.success || expires && !expires.success || !reason.success) go(path, "Enter a version, threshold, effective time, and reason.");
  const { supabase } = await requireAdministrator(path); const result = await invoke(supabase, "admin_create_campus_ambassador_completion_policy", { p_version: version.data, p_minimum_tasks: minimum.data, p_effective_at: effective.data, p_expires_at: expires?.success ? expires.data : null, p_reason: reason.data });
  if (result.error || result.data !== true) go(path, "The new completion policy version was not created.");
  changed([path, "/ambassadors/achievements"]); go(path, `Completion policy version ${version.data} recorded. Existing approved completions remain unchanged.`);
}

export async function adminCreateAchievementPolicyAction(form: FormData) {
  const path = "/admin/ambassadors/recognition";
  const key = z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).safeParse(value(form, "key"));
  const version = z.coerce.number().int().positive().safeParse(value(form, "version"));
  const title = z.string().trim().min(3).max(120).safeParse(value(form, "title"));
  const description = z.string().trim().min(12).max(1000).safeParse(value(form, "description"));
  const icon = z.enum(["graduation", "users", "sparkles", "handshake", "megaphone", "award", "calendar"]).safeParse(value(form, "icon"));
  const rule = z.enum(["training_approved", "qualified_referrals", "approved_task_categories", "manual_review", "programme_completion"]).safeParse(value(form, "rule"));
  const threshold = z.coerce.number().int().min(1).max(10000).safeParse(value(form, "threshold"));
  const categories = value(form, "categories").split(/[\s,]+/).filter(Boolean);
  const allowedCategories = new Set(["campus_promotion", "instagram_content", "linkedin_content", "promotional_reels", "poster_distribution", "awareness_session", "club_outreach", "opportunity_promotion", "student_feedback", "training_completion", "campus_partnership"]);
  const effective = z.string().datetime({ offset: true }).safeParse(value(form, "effective_at"));
  const reason = z.string().trim().min(8).max(1000).safeParse(value(form, "reason"));
  if (!key.success || !version.success || !title.success || !description.success || !icon.success || !rule.success || !threshold.success || !effective.success || !reason.success || categories.some((item) => !allowedCategories.has(item)) || (rule.success && rule.data === "approved_task_categories" && categories.length === 0) || (rule.success && rule.data !== "approved_task_categories" && categories.length > 0)) {
    go(path, "Enter a valid versioned achievement policy and only the task categories supported by the programme.");
  }
  const { supabase } = await requireAdministrator(path);
  const result = await invoke(supabase, "admin_create_campus_ambassador_achievement_policy", { p_key: key.data, p_version: version.data, p_title: title.data, p_description: description.data, p_icon: icon.data, p_rule: rule.data, p_threshold: threshold.data, p_categories: categories, p_effective_at: effective.data, p_reason: reason.data });
  if (result.error || result.data !== true) go(path, "The new achievement policy version was not created. Each policy key needs an increasing version.");
  changed([path, "/ambassadors/achievements"]);
  go(path, `Achievement policy ${key.data} version ${version.data} recorded. Existing award history was not modified.`);
}

export async function adminRemoveLeaderboardConsentAction(form: FormData) {
  const path = "/admin/ambassadors/recognition";
  const member = uuid.safeParse(value(form, "membership_id"));
  const reason = z.string().trim().min(8).max(1000).safeParse(value(form, "reason"));
  if (!member.success || !reason.success) go(path, "Provide the membership and a moderation reason.");
  const { supabase } = await requireAdministrator(path);
  const result = await invoke(supabase, "admin_remove_campus_ambassador_leaderboard_consent", { p_membership: member.data, p_reason: reason.data });
  if (result.error || result.data !== true) go(path, "The consent moderation action could not be completed. Reload the queue before trying again.");
  changed([path, "/ambassadors/leaderboard"]);
  go(path, "Leaderboard consent was removed. The alias no longer appears in subsequent reads.");
}

export async function adminRecordPartnershipAuthorizationAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const proposal = uuid.safeParse(value(form, "proposal_id")); const orgName = z.string().trim().min(2).max(200).safeParse(value(form, "organisation_name"));
  const permission = z.string().trim().min(4).max(1000).safeParse(value(form, "permission_reference")); const scope = z.string().trim().min(8).max(2000).safeParse(value(form, "approved_scope"));
  const effective = z.string().datetime({ offset: true }).safeParse(value(form, "effective_at")); const expires = z.string().datetime({ offset: true }).safeParse(value(form, "expires_at"));
  if (!proposal.success || !orgName.success || !permission.success || !scope.success || !effective.success || !expires.success) go(path, "Provide the approved proposal, written permission reference, scope, and dates.");
  const { supabase } = await requireAdministrator(path); const result = await invoke(supabase, "admin_record_campus_partnership_authorization", { p_proposal: proposal.data, p_org_name: orgName.data, p_permission_reference: permission.data, p_scope: scope.data, p_effective_at: effective.data, p_expires_at: expires.data, p_logo_allowed: value(form, "logo_allowed") === "true", p_public_listing_allowed: value(form, "public_listing_allowed") === "true" });
  if (result.error || typeof result.data !== "string") go(path, "The written authorization record was not saved.");
  changed([path, "/ambassadors/partnerships"]); go(path, "Separate written authorization was recorded. It does not publish a partnership claim.");
}

export async function adminAwardManualAmbassadorAchievementAction(form: FormData) {
  const path = "/admin/ambassadors/recognition"; const member = uuid.safeParse(value(form, "membership_id")); const key = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).safeParse(value(form, "achievement_key"));
  const ids = value(form, "evidence_ids").split(/[\s,]+/).filter(Boolean); const evidence = z.array(uuid).min(1).max(100).safeParse(ids); const reason = z.string().trim().min(12).max(2000).safeParse(value(form, "reason"));
  if (!member.success || !key.success || !evidence.success || !reason.success) go(path, "Provide the selected membership, valid reviewed evidence IDs, and a reason.");
  const { supabase } = await requireAdministrator(path); const result = await invoke(supabase, "admin_award_campus_ambassador_manual_achievement", { p_membership: member.data, p_key: key.data, p_evidence: evidence.data, p_reason: reason.data });
  if (result.error || typeof result.data !== "string") go(path, "Manual recognition was not awarded. Confirm the feature gate, definition, and approved evidence.");
  changed([path, "/ambassadors/achievements", "/ambassadors/certificates"]); go(path, "A reviewed recognition record was added with idempotent evidence references.");
}

export async function setCertificatePublicVerificationAction(previous: { error: string | null; link: string | null }, form: FormData): Promise<{ error: string | null; link: string | null }> {
  const cert = uuid.safeParse(value(form, "certificate_id")); const member = membership(form); const enabledValue = value(form, "enabled");
  if (!cert.success || !member.success || !["true", "false"].includes(enabledValue)) return { error: "Choose a valid issued certificate and consent setting.", link: null };
  try {
    const { supabase } = await requireStudentUser("/ambassadors/certificates");
    const result = await invoke(supabase, "set_my_campus_ambassador_certificate_publication", { p_certificate: cert.data, p_enabled: enabledValue === "true", p_show_name: enabledValue === "true" && value(form, "show_name") === "true" });
    if (result.error) return { error: "Public verification was not changed. Check that the feature is enabled and the certificate remains issued.", link: null };
    changed(["/ambassadors/certificates"]);
    if (enabledValue === "false") return { error: null, link: null };
    if (typeof result.data !== "string" || !/^[a-f0-9]{64}$/.test(result.data)) return { error: "The token was not returned in the expected format.", link: null };
    const origin = getTrustedSiteOrigin();
    return { error: null, link: new URL(`/credentials/verify/${result.data}`, origin).toString() };
  } catch {
    return { error: previous.error ? "The request could not be completed. Please retry." : "The request could not be completed. Check the application origin and try again.", link: null };
  }
}
