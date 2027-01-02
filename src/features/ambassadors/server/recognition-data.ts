import "server-only";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

type RpcResult = { data: unknown; error: { message: string } | null };
type RpcClient = { rpc(name: string, args?: Record<string, unknown>): Promise<RpcResult> };

async function readRpc<T>(client: SupabaseClient<Database>, name: string, args: Record<string, unknown>, schema: z.ZodType<T>): Promise<T> {
  const result = await (client as unknown as RpcClient).rpc(name, args);
  if (result.error) throw new Error("Recognition information is temporarily unavailable.");
  const parsed = schema.safeParse(result.data);
  if (!parsed.success) throw new Error("Recognition information could not be validated.");
  return parsed.data;
}

const uuid = z.string().uuid();
const achievement = z.object({ id: uuid, key: z.string(), title: z.string(), description: z.string(), icon: z.string(), status: z.string(), issued_at: z.string(), reason: z.string().nullable() });
const certificate = z.object({ id: uuid, certificate_number: z.string().nullable(), type: z.string(), status: z.string(), issued_at: z.string().nullable(), review_feedback: z.string().nullable(), show_recipient: z.boolean().nullable(), public_active: z.boolean().nullable() });
const recognition = z.object({ enabled: z.boolean(), achievements_enabled: z.boolean().optional().default(false), certificates_enabled: z.boolean().optional().default(false), public_verification_enabled: z.boolean().optional().default(false), achievements: z.array(achievement), certificates: z.array(certificate) });
const scopeRow = z.object({ scope: z.enum(["programme", "cohort", "campus"]), id: uuid, label: z.string() });
const scopes = z.object({ enabled: z.boolean(), rows: z.array(scopeRow) });
const leaderboardPreference = z.object({ membership_id: uuid, opted_in: z.boolean(), public_alias: z.string().nullable(), show_campus: z.boolean() });
const boardRow = z.object({ position: z.number().int().positive(), rank: z.number().int().positive(), alias: z.string(), score: z.number().int(), campus: z.string().nullable(), badges: z.array(z.string()) });
const leaderboard = z.object({ enabled: z.boolean(), suppressed: z.boolean(), minimum: z.number().int(), total: z.number().int().nonnegative(), rows: z.array(boardRow) });
const completionReview = z.object({ id: uuid, status: z.string(), submitted_at: z.string(), updated_at: z.string(), feedback: z.string().nullable() });
const completionStatus = z.object({ enabled: z.boolean(), completed_at: z.string().nullable(), policy_version: z.number().int().nullable(), approved_activities: z.number().int().nonnegative(), minimum_approved_activities: z.number().int().nullable(), reviews: z.array(completionReview) });
const appeal = z.object({ id: uuid, certificate_id: uuid, category: z.string(), message: z.string(), status: z.string(), feedback: z.string().nullable(), created_at: z.string(), updated_at: z.string() });
const resource = z.object({ id: uuid, campaign_id: uuid, category: z.string(), label: z.string(), description: z.string(), url: z.string(), source_provenance: z.string(), usage_rights: z.string(), instructions: z.string(), accessibility_text: z.string().nullable(), version: z.number().int(), expires_at: z.string().nullable() });
const partnership = z.object({ id: uuid, category: z.string(), organisation_name: z.string(), objective: z.string(), activities: z.string(), expected_month: z.string().nullable(), expected_participation: z.number().int().nullable(), website: z.string().nullable(), summary: z.string(), status: z.string(), feedback: z.string().nullable(), created_at: z.string(), updated_at: z.string() });

export type RecognitionState = z.infer<typeof recognition>;
export type LeaderboardScope = z.infer<typeof scopeRow>;
export type LeaderboardData = z.infer<typeof leaderboard>;
export type CompletionStatus = z.infer<typeof completionStatus>;
export type CertificateAppeal = z.infer<typeof appeal>;
export type MarketingResource = z.infer<typeof resource>;
export type PartnershipProposal = z.infer<typeof partnership>;
export type PartnershipWorkspace = { enabled: boolean; rows: PartnershipProposal[] };

export async function getRecognition(client: SupabaseClient<Database>, id: string) {
  return readRpc(client, "my_campus_ambassador_recognition", { p_membership: id }, recognition);
}
export async function getLeaderboardScopes(client: SupabaseClient<Database>) {
  return readRpc(client, "my_campus_ambassador_leaderboard_scopes", {}, scopes);
}
export async function getLeaderboardPreferences(client: SupabaseClient<Database>) {
  return readRpc(client, "my_campus_ambassador_leaderboard_preferences", {}, z.object({ rows: z.array(leaderboardPreference) }));
}
export async function getLeaderboard(client: SupabaseClient<Database>, scope: LeaderboardScope["scope"], id: string) {
  return readRpc(client, "my_campus_ambassador_leaderboard", { p_scope: scope, p_scope_id: id, p_limit: 25, p_offset: 0 }, leaderboard);
}
export async function getCompletionStatus(client: SupabaseClient<Database>, id: string) {
  return readRpc(client, "my_campus_ambassador_completion_status", { p_membership: id }, completionStatus);
}
export async function getCertificateAppeals(client: SupabaseClient<Database>, id: string) {
  return readRpc(client, "my_campus_ambassador_certificate_appeals", { p_membership: id }, z.array(appeal));
}
export async function getMarketingResources(client: SupabaseClient<Database>, id: string) {
  return readRpc(client, "my_campus_ambassador_marketing_resources", { p_membership: id }, z.object({ enabled: z.boolean(), rows: z.array(resource) }));
}
export async function getPartnershipProposals(client: SupabaseClient<Database>, id: string): Promise<PartnershipWorkspace> {
  return readRpc(client, "my_campus_ambassador_partnerships", { p_membership: id }, z.object({ enabled: z.boolean(), rows: z.array(partnership) }));
}
export async function getAdminRecognitionQueue(client: SupabaseClient<Database>) {
  return readRpc(client, "admin_campus_ambassador_recognition_queue", { p_limit: 25, p_offset: 0 }, z.object({
    certificates: z.array(z.object({ id: uuid, membership_id: uuid, type: z.string(), recipient: z.string(), status: z.string(), requested_at: z.string(), reason: z.string().nullable() })),
    appeals: z.array(z.object({ id: uuid, certificate_id: uuid, membership_id: uuid, category: z.string(), message: z.string(), status: z.string(), updated_at: z.string() })),
    partnerships: z.array(z.object({ id: uuid, membership_id: uuid, applicant_name: z.string(), college_name: z.string(), name: z.string(), category: z.string(), objective: z.string(), activities: z.string(), expected_month: z.string().nullable(), expected_participation: z.number().int().nullable(), website: z.string().nullable(), summary: z.string(), status: z.string(), feedback: z.string().nullable(), internal_note: z.string().nullable(), updated_at: z.string() })),
    leaderboards: z.array(z.object({ membership_id: uuid, alias: z.string(), show_campus: z.boolean(), campus: z.string(), programme: z.string(), cohort: z.string(), consent_at: z.string(), score: z.number().int() })),
  }));
}
export async function getAdminCompletionQueue(client: SupabaseClient<Database>) {
  return readRpc(client, "admin_campus_ambassador_completion_queue", { p_limit: 25, p_offset: 0 }, z.object({
    total: z.number().int().nonnegative(),
    rows: z.array(z.object({ id: uuid, membership_id: uuid, applicant_name: z.string(), college_name: z.string(), programme_name: z.string(), cohort_name: z.string(), status: z.string(), policy_version: z.number().int(), submitted_at: z.string(), feedback: z.string().nullable() })),
  }));
}
export async function getAdminRecognitionConfiguration(client: SupabaseClient<Database>) {
  return readRpc(client, "admin_campus_ambassador_recognition_configuration", {}, z.object({
    features: z.record(z.string(), z.boolean()),
    achievement_policies: z.array(z.object({ key: z.string(), version: z.number().int().positive(), title: z.string(), description: z.string(), icon: z.string(), rule: z.string(), threshold: z.number().int().positive(), categories: z.array(z.string()), effective_at: z.string(), expires_at: z.string().nullable() })),
    certificate_policies: z.array(z.object({ type: z.string(), version: z.number().int(), enabled: z.boolean(), minimum_approved_tasks: z.number().int(), effective_at: z.string(), expires_at: z.string().nullable() })),
    completion_policy: z.object({ version: z.number().int(), minimum_approved_tasks: z.number().int(), effective_at: z.string(), expires_at: z.string().nullable() }).nullable(),
  }));
}
