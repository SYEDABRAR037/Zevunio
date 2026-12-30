"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdministrator, requireStudentUser } from "@/features/auth/server/access";

type RpcClient = { rpc(name: string, args?: Record<string, unknown>): Promise<{ error: { message: string } | null; data: unknown }> };
const rpcClient = (client: unknown) => client as RpcClient;
const field = (data: FormData, name: string) => { const value = data.get(name); return typeof value === "string" ? value.trim() : ""; };
function notice(path: string, message: string): never { redirect(`${path}?notice=${encodeURIComponent(message)}`); }
const Uuid = z.string().uuid();
async function invoke(client: unknown, name: string, args: Record<string, unknown>) { return rpcClient(client).rpc(name, args); }

export async function saveOrSubmitAmbassadorApplicationAction(formData: FormData) {
  const { supabase } = await requireStudentUser("/ambassadors/apply");
  const cohort = Uuid.safeParse(field(formData, "cohort_id"));
  const appText = field(formData, "application_id");
  const app = appText ? Uuid.safeParse(appText) : null;
  const intent = z.enum(["save", "submit"]).safeParse(field(formData, "intent"));
  const motivation = field(formData, "motivation");
  const leadership = field(formData, "leadership_experience");
  const outreach = field(formData, "campus_outreach_proposal");
  const terms = field(formData, "terms_policy_id");
  const conduct = field(formData, "conduct_policy_id");
  const acceptsPolicies = field(formData, "accept_terms") === "yes" && field(formData, "accept_conduct") === "yes";
  if (!cohort.success || (app && !app.success) || !intent.success
      || [motivation, leadership, outreach].some((item) => item.length > 5000)
      || (intent.data === "submit" && (!Uuid.safeParse(terms).success || !Uuid.safeParse(conduct).success || !acceptsPolicies))) {
    notice("/ambassadors/apply", "Check the application fields and try again.");
  }
  const result = await invoke(supabase, "save_campus_ambassador_application_draft", {
    p_cohort_id: cohort.data, p_application_id: app?.success ? app.data : null,
    p_motivation: motivation, p_leadership_experience: leadership, p_campus_outreach_proposal: outreach,
  });
  if (result.error || typeof result.data !== "string") notice("/ambassadors/apply", "The draft could not be saved. Confirm that applications are open for your verified campus.");
  if (intent.data === "submit") {
    const submitted = await invoke(supabase, "submit_campus_ambassador_application", {
      p_application_id: result.data, p_terms_policy_id: terms, p_conduct_policy_id: conduct,
      p_accepted_terms: true, p_accepted_conduct: true,
    });
    if (submitted.error) notice("/ambassadors/apply", "Your draft was saved, but submission was declined. Check the required response length, current policies and application dates.");
    revalidatePath("/admin/ambassadors");
    revalidatePath("/ambassadors/apply");
    notice("/ambassadors/apply", "Your application has been submitted.");
  }
  revalidatePath("/ambassadors/apply");
  notice("/ambassadors/apply", "Your draft was saved securely.");
}

export async function withdrawAmbassadorApplicationAction(formData: FormData) {
  const { supabase } = await requireStudentUser("/ambassadors/apply");
  const app = Uuid.safeParse(field(formData, "application_id"));
  if (!app.success) notice("/ambassadors/apply", "Choose a valid application.");
  const result = await invoke(supabase, "withdraw_campus_ambassador_application", { p_application_id: app.data });
  if (result.error) notice("/ambassadors/apply", "The application cannot be withdrawn in its current status.");
  revalidatePath("/ambassadors/apply");
  notice("/ambassadors/apply", "Your application was withdrawn.");
}

export async function createAmbassadorProgrammeAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const slug = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80).safeParse(field(formData, "slug"));
  const name = z.string().trim().min(3).max(160).safeParse(field(formData, "name"));
  const description = z.string().trim().min(20).max(8000).safeParse(field(formData, "description"));
  const eligibility = z.string().max(4000).safeParse(field(formData, "eligibility_description"));
  if (!slug.success || !name.success || !description.success || !eligibility.success) notice("/admin/ambassadors", "Enter valid programme details.");
  const result = await invoke(supabase, "admin_create_campus_ambassador_programme", {
    p_slug: slug.data, p_name: name.data, p_description: description.data, p_eligibility_description: eligibility.data,
  });
  if (result.error) notice("/admin/ambassadors", "The programme could not be created. Check its slug and details.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "Programme created as a draft.");
}

export async function updateAmbassadorProgrammeAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const programme = Uuid.safeParse(field(formData, "programme_id"));
  const name = z.string().trim().min(3).max(160).safeParse(field(formData, "name"));
  const description = z.string().trim().min(20).max(8000).safeParse(field(formData, "description"));
  const eligibility = z.string().max(4000).safeParse(field(formData, "eligibility_description"));
  if (!programme.success || !name.success || !description.success || !eligibility.success) notice("/admin/ambassadors", "Enter valid programme details.");
  const result = await invoke(supabase, "admin_update_campus_ambassador_programme", {
    p_programme_id: programme.data, p_name: name.data, p_description: description.data,
    p_eligibility_description: eligibility.data,
  });
  if (result.error) notice("/admin/ambassadors", "Programme details can only be changed while it is a draft or scheduled.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "Programme details updated.");
}

export async function createAmbassadorCohortAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const programme = Uuid.safeParse(field(formData, "programme_id"));
  const name = z.string().trim().min(2).max(160).safeParse(field(formData, "name"));
  const description = z.string().max(4000).safeParse(field(formData, "description"));
  const rawTimes = ["application_opens_at", "application_closes_at", "starts_at", "ends_at"].map((key) => field(formData, key));
  const times = rawTimes.map((value) => z.string().datetime({ offset: true }).safeParse(value));
  const rawCapacity = field(formData, "capacity");
  const capacity = rawCapacity ? z.coerce.number().int().min(1).max(100000).safeParse(rawCapacity) : null;
  if (!programme.success || !name.success || !description.success || times.some((item) => !item.success) || (capacity && !capacity.success)) {
    notice("/admin/ambassadors", "Enter valid cohort dates with time zones and a valid capacity.");
  }
  const result = await invoke(supabase, "admin_create_campus_ambassador_cohort", {
    p_programme_id: programme.data, p_name: name.data, p_description: description.data,
    p_application_opens_at: new Date(rawTimes[0]).toISOString(), p_application_closes_at: new Date(rawTimes[1]).toISOString(),
    p_starts_at: new Date(rawTimes[2]).toISOString(), p_ends_at: new Date(rawTimes[3]).toISOString(),
    p_capacity: capacity?.success ? capacity.data : null,
  });
  if (result.error) notice("/admin/ambassadors", "The cohort could not be created. Check its dates, capacity and programme status.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "Cohort created as a draft.");
}

export async function updateAmbassadorCohortAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const cohort = Uuid.safeParse(field(formData, "cohort_id"));
  const name = z.string().trim().min(2).max(160).safeParse(field(formData, "name"));
  const description = z.string().max(4000).safeParse(field(formData, "description"));
  const rawTimes = ["application_opens_at", "application_closes_at", "starts_at", "ends_at"].map((key) => field(formData, key));
  const times = rawTimes.map((value) => z.string().datetime({ offset: true }).safeParse(value));
  const rawCapacity = field(formData, "capacity");
  const capacity = rawCapacity ? z.coerce.number().int().min(1).max(100000).safeParse(rawCapacity) : null;
  if (!cohort.success || !name.success || !description.success || times.some((item) => !item.success) || (capacity && !capacity.success)) {
    notice("/admin/ambassadors", "Enter valid cohort dates with time zones and a valid capacity.");
  }
  const result = await invoke(supabase, "admin_update_campus_ambassador_cohort", {
    p_cohort_id: cohort.data, p_name: name.data, p_description: description.data,
    p_application_opens_at: new Date(rawTimes[0]).toISOString(), p_application_closes_at: new Date(rawTimes[1]).toISOString(),
    p_starts_at: new Date(rawTimes[2]).toISOString(), p_ends_at: new Date(rawTimes[3]).toISOString(),
    p_capacity: capacity?.success ? capacity.data : null,
  });
  if (result.error) notice("/admin/ambassadors", "Cohort details can only be changed while it is a draft or scheduled.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "Cohort details updated.");
}

export async function addAmbassadorCampusCapacityAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const cohort = Uuid.safeParse(field(formData, "cohort_id"));
  const college = Uuid.safeParse(field(formData, "college_id"));
  const capacity = z.coerce.number().int().min(1).max(10000).safeParse(field(formData, "capacity"));
  if (!cohort.success || !college.success || !capacity.success) notice("/admin/ambassadors", "Choose a canonical institution and valid campus capacity.");
  const result = await invoke(supabase, "admin_add_campus_ambassador_campus", { p_cohort_id: cohort.data, p_college_id: college.data, p_capacity: capacity.data });
  if (result.error) notice("/admin/ambassadors", "Campus capacity could not be saved. The cohort may already be open.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "Verified-campus capacity was saved.");
}

export async function addAmbassadorPolicyAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const programme = Uuid.safeParse(field(formData, "programme_id"));
  const kind = z.enum(["terms", "conduct"]).safeParse(field(formData, "policy_type"));
  const title = z.string().trim().min(3).max(160).safeParse(field(formData, "title"));
  const body = z.string().trim().min(20).max(50000).safeParse(field(formData, "body"));
  if (!programme.success || !kind.success || !title.success || !body.success) notice("/admin/ambassadors", "Enter valid versioned policy content.");
  const result = await invoke(supabase, "admin_add_campus_ambassador_policy", {
    p_programme_id: programme.data, p_policy_type: kind.data, p_title: title.data, p_body: body.data,
  });
  if (result.error) notice("/admin/ambassadors", "A policy version can only be added before the programme opens.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "A new immutable policy version was added.");
}

export async function setAmbassadorLifecycleAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const cohortText = field(formData, "cohort_id");
  const programmeText = field(formData, "programme_id");
  const id = Uuid.safeParse(cohortText || programmeText);
  const status = z.enum(["scheduled", "open", "closed", "active", "completed", "archived"]).safeParse(field(formData, "status"));
  if (!id.success || !status.success || (!!cohortText === !!programmeText)) notice("/admin/ambassadors", "Choose one valid programme or cohort transition.");
  const result = await invoke(supabase, cohortText ? "admin_set_campus_ambassador_cohort_status" : "admin_set_campus_ambassador_programme_status",
    cohortText ? { p_cohort_id: id.data, p_status: status.data } : { p_programme_id: id.data, p_status: status.data });
  if (result.error) notice("/admin/ambassadors", "The transition was declined. Check status order, capacity, dates and intake approval.");
  revalidatePath("/admin/ambassadors");
  notice("/admin/ambassadors", "Lifecycle status updated.");
}

export async function reviewAmbassadorApplicationAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const app = Uuid.safeParse(field(formData, "application_id"));
  const decision = z.enum(["shortlisted", "changes_requested", "selected", "waitlisted", "rejected"]).safeParse(field(formData, "decision"));
  const feedback = field(formData, "feedback");
  const note = field(formData, "internal_note");
  if (!app.success || !decision.success || (feedback && (feedback.length < 8 || feedback.length > 2000))
      || (["changes_requested", "rejected"].includes(decision.success ? decision.data : "") && feedback.length < 8)
      || (note && (note.length < 8 || note.length > 4000))) notice("/admin/ambassadors", "Provide a valid decision and required student-facing feedback.");
  const result = await invoke(supabase, "admin_review_campus_ambassador_application", {
    p_application_id: app.data, p_decision: decision.data, p_feedback: feedback || null, p_internal_note: note || null,
  });
  if (result.error) notice("/admin/ambassadors", "The review was declined. Check application state, current capacity and permissions.");
  revalidatePath("/admin/ambassadors");
  revalidatePath("/ambassadors/apply");
  notice("/admin/ambassadors", "Application decision saved and notification recorded.");
}

export async function updateAmbassadorMembershipAction(formData: FormData) {
  const { supabase } = await requireAdministrator("/admin/ambassadors");
  const membership = Uuid.safeParse(field(formData, "membership_id"));
  const status = z.enum(["training_pending", "active", "suspended", "withdrawn", "expired", "revoked"]).safeParse(field(formData, "status"));
  const reason = field(formData, "reason");
  const rawPermissions = formData.getAll("permission").filter((value): value is string => typeof value === "string");
  const permissions = z.array(z.enum(["campus_outreach", "campaign_reporting", "approved_resource_access"])).max(3).safeParse(rawPermissions);
  const markTraining = field(formData, "training_complete") === "yes";
  if (!membership.success || !status.success || !permissions.success || (reason && (reason.length < 8 || reason.length > 1000))
      || (["suspended", "withdrawn", "expired", "revoked"].includes(status.success ? status.data : "") && reason.length < 8)) {
    notice("/admin/ambassadors", "Provide a valid membership status, scoped permission and required reason.");
  }
  const result = await invoke(supabase, "admin_update_campus_ambassador_membership", {
    p_membership_id: membership.data, p_status: status.data, p_reason: reason || null,
    p_scoped_permissions: permissions.data, p_mark_training_complete: markTraining,
  });
  if (result.error) notice("/admin/ambassadors", "Activation requires completed training, an active cohort and current eligibility.");
  revalidatePath("/admin/ambassadors");
  revalidatePath("/ambassadors/apply");
  notice("/admin/ambassadors", "Scoped membership status updated.");
}
