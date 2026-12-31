import "server-only";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

type RpcResult = { data: unknown; error: { message: string } | null };
type RpcClient = { rpc(name: string, args?: Record<string, unknown>): Promise<RpcResult> };
const invoke = (client: SupabaseClient<Database>, name: string, args: Record<string, unknown>) =>
  (client as unknown as RpcClient).rpc(name, args);

const Contribution = z.object({
  type: z.string(),
  points_delta: z.number().int(),
  entry_type: z.enum(["award", "reversal"]),
  created_at: z.string(),
});
const CampaignMetric = z.object({
  campaign_id: z.string().uuid(),
  title: z.string(),
  visits: z.number().int().nonnegative(),
  attributed_signups: z.number().int().nonnegative(),
  qualified_referrals: z.number().int().nonnegative(),
  conversion_rate: z.number().nonnegative(),
});
const Growth = z.object({
  enabled: z.boolean(),
  message: z.string().optional(),
  visits: z.number().int().nonnegative().optional(),
  attributed_signups: z.number().int().nonnegative().optional(),
  email_confirmed: z.number().int().nonnegative().optional(),
  verified_students: z.number().int().nonnegative().optional(),
  qualified_referrals: z.number().int().nonnegative().optional(),
  pending_referrals: z.number().int().nonnegative().optional(),
  reversed_referrals: z.number().int().nonnegative().optional(),
  approved_contributions: z.number().int().nonnegative().optional(),
  impact_score: z.number().int().optional(),
  z_points_balance: z.number().int().optional(),
  campaigns: z.array(CampaignMetric).optional(),
  recent_contributions: z.array(Contribution).optional(),
});
const TrackingLink = z.object({
  public_code: z.string().regex(/^[a-f0-9]{36}$/),
  link_kind: z.string(),
  channel: z.string(),
  campaign_title: z.string().nullable(),
  destination_path: z.string(),
  status: z.enum(["active", "expired", "revoked"]),
  expires_at: z.string(),
  visits: z.number().int().nonnegative(),
});
const NullableCount = z.number().int().nonnegative().nullable();
const AdminGroup = z.object({
  id: z.string().uuid(),
  name: z.string(),
  suppressed: z.boolean(),
  active_ambassadors: NullableCount.optional(),
  visits: NullableCount.optional(),
  attributed_signups: NullableCount.optional(),
  qualified_referrals: NullableCount.optional(),
  impact_score: NullableCount.optional(),
  programme_id: z.string().uuid().optional(),
  state: z.string().nullable().optional(),
});
const AdminCampaign = z.object({
  campaign_id: z.string().uuid(),
  title: z.string(),
  programme_id: z.string().uuid(),
  cohort_id: z.string().uuid(),
  visits: NullableCount,
  attributed_signups: NullableCount,
  email_confirmed: NullableCount,
  verified_students: NullableCount,
  qualified_referrals: NullableCount,
  suppressed: z.boolean(),
});
const AdminSummary = z.object({
  suppressed: z.boolean(),
  active_ambassadors: NullableCount,
  visits: NullableCount,
  attributed_signups: NullableCount,
  email_confirmed: NullableCount,
  verified_students: NullableCount,
  qualified_referrals: NullableCount,
  impact_score: NullableCount,
});
const AdminGrowth = z.object({
  enabled: z.boolean(),
  message: z.string().optional(),
  summary: AdminSummary.optional(),
  total: z.number().int().nonnegative().optional(),
  rows: z.array(AdminCampaign).optional(),
  programmes: z.array(AdminGroup).optional(),
  cohorts: z.array(AdminGroup).optional(),
  campuses: z.array(AdminGroup).optional(),
});
const ImpactLedger = z.object({
  total: z.number().int().nonnegative(),
  rows: z.array(z.object({
    id: z.string().uuid(),
    contribution_type: z.string(),
    entry_type: z.enum(["award", "reversal"]),
    points_delta: z.number().int(),
    source_id: z.string().uuid(),
    created_at: z.string(),
    reason: z.string().nullable(),
  })),
});

async function read<T>(result: RpcResult, schema: z.ZodType<T>, message: string): Promise<T> {
  if (result.error) throw new Error(message);
  const parsed = schema.safeParse(result.data);
  if (!parsed.success) throw new Error(message);
  return parsed.data;
}

export async function getAmbassadorGrowth(
  client: SupabaseClient<Database>, membershipId: string, since: string | null, until: string | null,
  campaignId: string | null, referralStatus: string | null = null,
) {
  const reconciliation = await invoke(client, "reconcile_my_campus_ambassador_impact", { p_membership: membershipId });
  if (reconciliation.error) throw new Error("Campus Impact Score could not be reconciled.");
  return read(await invoke(client, "my_campus_ambassador_growth", {
    p_membership: membershipId,
    p_since: since,
    p_until: until,
    p_campaign_id: campaignId,
    p_referral_status: referralStatus,
  }), Growth, "Campus growth analytics are temporarily unavailable.");
}

export async function getAmbassadorTrackingLinks(client: SupabaseClient<Database>, membershipId: string) {
  return read(await invoke(client, "my_campus_ambassador_tracking_links", { p_membership: membershipId }),
    z.array(TrackingLink), "Ambassador tracking links are temporarily unavailable.");
}

export async function getAdminAmbassadorGrowth(
  client: SupabaseClient<Database>, filters: {
    since: string | null; until: string | null; programmeId: string | null; cohortId: string | null;
    collegeId: string | null; campaignId: string | null; offset?: number;
  },
) {
  return read(await invoke(client, "admin_campus_ambassador_growth", {
    p_since: filters.since,
    p_until: filters.until,
    p_limit: 25,
    p_offset: filters.offset ?? 0,
    p_programme_id: filters.programmeId,
    p_cohort_id: filters.cohortId,
    p_college_id: filters.collegeId,
    p_campaign_id: filters.campaignId,
  }), AdminGrowth, "Administrator growth analytics are temporarily unavailable.");
}

export async function getAdminImpactLedger(client: SupabaseClient<Database>, membershipId: string) {
  return read(await invoke(client, "admin_campus_ambassador_impact_ledger", {
    p_membership: membershipId, p_limit: 25, p_offset: 0,
  }), ImpactLedger, "Impact history is temporarily unavailable.");
}

export type AmbassadorGrowth = z.infer<typeof Growth>;
export type AmbassadorTrackingLink = z.infer<typeof TrackingLink>;
export type AdminAmbassadorGrowth = z.infer<typeof AdminGrowth>;
export type AdminAmbassadorImpactLedger = z.infer<typeof ImpactLedger>;
