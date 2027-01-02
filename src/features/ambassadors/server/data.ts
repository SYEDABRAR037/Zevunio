import "server-only";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const Policy = z.object({ id: z.string().uuid(), version: z.number().int().positive(), title: z.string(), body: z.string() }).nullable();
const Cohort = z.object({ cohort_id: z.string().uuid(), name: z.string(), description: z.string(),
  application_opens_at: z.string(), application_closes_at: z.string(), starts_at: z.string(), ends_at: z.string(), terms: Policy, conduct: Policy });
const PublicProgramme = z.object({ programme_id: z.string().uuid(), slug: z.string(), name: z.string(), description: z.string(),
  eligibility_description: z.string(), cohorts: z.array(Cohort) });
const AvailableCohort = z.object({ programme_id: z.string().uuid(), programme_name: z.string(), programme_slug: z.string(),
  programme_description: z.string(), eligibility_description: z.string(), cohort_id: z.string().uuid(), cohort_name: z.string(),
  cohort_description: z.string(), application_opens_at: z.string(), application_closes_at: z.string(), starts_at: z.string(),
  ends_at: z.string(), terms: Policy, conduct: Policy });
const Application = z.object({ application_id: z.string().uuid(), cohort_id: z.string().uuid(), cohort_name: z.string(),
  programme_id: z.string().uuid(), programme_name: z.string(), college_name: z.string(), motivation: z.string(),
  leadership_experience: z.string(), campus_outreach_proposal: z.string(), status: z.string(),
  submitted_at: z.string().nullable(), updated_at: z.string(), latest_feedback: z.string().nullable() });
const AdminProgramme = z.object({ programme_id: z.string().uuid(), slug: z.string(), name: z.string(), description: z.string(),
  eligibility_description: z.string(), status: z.string(), created_at: z.string(), updated_at: z.string(),
  terms_version: z.number().int().nullable(), conduct_version: z.number().int().nullable(),
  current_policies: z.array(z.object({ policy_type: z.enum(["terms", "conduct"]), version: z.number().int().positive(), title: z.string(), body: z.string() })),
  cohorts: z.array(z.object({ cohort_id: z.string().uuid(), name: z.string(), description: z.string(), status: z.string(),
    application_opens_at: z.string(), application_closes_at: z.string(), starts_at: z.string(), ends_at: z.string(), capacity: z.number().int().nullable(),
    campuses: z.array(z.object({ college_id: z.string().uuid(), college_name: z.string(), capacity: z.number().int() })) })) });
const AdminApplication = z.object({ application_id: z.string().uuid(), applicant_user_id: z.string().uuid(), applicant_name: z.string(),
  cohort_id: z.string().uuid(), cohort_name: z.string(), programme_name: z.string(), college_id: z.string().uuid(), college_name: z.string(),
  status: z.string(), motivation: z.string(), leadership_experience: z.string(), campus_outreach_proposal: z.string(),
  submitted_at: z.string().nullable(), updated_at: z.string(), history: z.array(z.object({ previous_status: z.string().nullable(),
    new_status: z.string(), applicant_feedback: z.string().nullable(), internal_note: z.string().nullable(), actor_kind: z.string(), created_at: z.string() })) });
const Membership = z.object({ membership_id: z.string().uuid(), applicant_user_id: z.string().uuid(), applicant_name: z.string(),
  programme_name: z.string(), cohort_name: z.string(), college_name: z.string(), status: z.string(), training_completed: z.boolean(),
  training_review_status: z.enum(["pending", "approved", "changes_requested"]),
  permissions: z.array(z.string()), status_reason: z.string().nullable(), updated_at: z.string() });
const MyMembership = z.object({ membership_id: z.string().uuid(), programme_name: z.string(), cohort_name: z.string(), college_name: z.string(),
  status: z.string(), training_completed: z.boolean(), permissions: z.array(z.string()), starts_at: z.string(), ends_at: z.string(),
  currently_authorized: z.boolean() });
const Institution = z.object({ college_id: z.string().uuid(), name: z.string(), city: z.string().nullable(), state: z.string().nullable() });

type RpcResponse = { data: unknown; error: { message: string } | null };
type RpcCompatibleClient = { rpc(name: string, args?: Record<string, unknown>): Promise<RpcResponse> };
async function call<T>(client: SupabaseClient<Database>, name: string, args: Record<string, unknown>, schema: z.ZodType<T>): Promise<T> {
  const result = await (client as unknown as RpcCompatibleClient).rpc(name, args);
  if (result.error) throw new Error("Campus Ambassador records are temporarily unavailable.");
  const parsed = schema.safeParse(result.data);
  if (!parsed.success) throw new Error("Campus Ambassador data could not be validated.");
  return parsed.data;
}

export type PublicAmbassadorProgramme = z.infer<typeof PublicProgramme>;
export type AvailableAmbassadorCohort = z.infer<typeof AvailableCohort>;
export type AmbassadorApplication = z.infer<typeof Application>;
export type AdminAmbassadorProgramme = z.infer<typeof AdminProgramme>;
export type AdminAmbassadorApplication = z.infer<typeof AdminApplication>;
export type AdminAmbassadorMembership = z.infer<typeof Membership>;
export type MyAmbassadorMembership = z.infer<typeof MyMembership>;
export type AmbassadorInstitution = z.infer<typeof Institution>;

export async function getPublicAmbassadorProgrammes() {
  const client = await createSupabaseServerClient();
  return call(client, "campus_ambassador_public_programmes", {}, z.array(PublicProgramme));
}
export async function getMyAmbassadorApplications(client: SupabaseClient<Database>) {
  return call(client, "my_campus_ambassador_applications", {}, z.array(Application));
}
export async function getAvailableAmbassadorCohorts(client: SupabaseClient<Database>) {
  return call(client, "my_campus_ambassador_available_cohorts", {}, z.array(AvailableCohort));
}
export async function getAdminAmbassadorConfiguration(client: SupabaseClient<Database>) {
  return call(client, "admin_campus_ambassador_configuration", {}, z.object({ applications_enabled: z.boolean(), campaigns_enabled: z.boolean(), enablement: z.string() }));
}
export async function getAdminAmbassadorProgrammes(client: SupabaseClient<Database>) {
  return call(client, "admin_campus_ambassador_programmes", {}, z.array(AdminProgramme));
}
export async function getAdminAmbassadorApplications(client: SupabaseClient<Database>, search: string, status: string | null, offset: number) {
  return call(client, "admin_campus_ambassador_applications", { p_search: search, p_status: status, p_limit: 25, p_offset: offset },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(AdminApplication) }));
}
export async function getAdminAmbassadorMemberships(client: SupabaseClient<Database>, offset: number, status: string | null = null) {
  return call(client, "admin_campus_ambassador_memberships_by_status", { p_status: status, p_limit: 25, p_offset: offset },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(Membership) }));
}
export async function getMyAmbassadorMemberships(client: SupabaseClient<Database>) {
  return call(client, "my_campus_ambassador_memberships", {}, z.array(MyMembership));
}
export async function searchAmbassadorInstitutions(client: SupabaseClient<Database>, query: string) {
  if (query.trim().length < 2) return [];
  return call(client, "admin_search_campus_ambassador_institutions", { p_query: query, p_limit: 20 }, z.array(Institution));
}
