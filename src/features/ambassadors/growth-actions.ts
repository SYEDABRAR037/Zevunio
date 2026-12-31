"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStudentUser } from "@/features/auth/server/access";
import { requireAdministrator } from "@/features/auth/server/access";

type RpcClient = { rpc(name: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { message: string } | null }> };
const invoke = (client: unknown, name: string, args: Record<string, unknown>) => (client as RpcClient).rpc(name, args);
const text = (form: FormData, key: string) => { const value = form.get(key); return typeof value === "string" ? value.trim() : ""; };
const uuid = z.string().uuid();
function notice(path: string, message: string): never { redirect(`${path}?notice=${encodeURIComponent(message)}`); }

export async function createAmbassadorTrackingLinkAction(form: FormData) {
  const membership = uuid.safeParse(text(form, "membership_id"));
  const kind = z.enum(["personal_referral", "campaign", "opportunity_awareness", "campus_awareness"]).safeParse(text(form, "link_kind"));
  const campaignValue = text(form, "campaign_id");
  const campaign = campaignValue ? uuid.safeParse(campaignValue) : null;
  const channel = z.enum(["campus", "instagram", "linkedin", "reels", "clubs", "sessions", "other"]).safeParse(text(form, "channel"));
  const destination = z.enum(["/signup/student", "/explore"]).safeParse(text(form, "destination_path"));
  if (!membership.success || !kind.success || !channel.success || !destination.success
    || (kind.data === "campaign" && !campaign?.success) || (kind.data !== "campaign" && campaignValue)) {
    notice("/ambassadors/growth", "Choose a valid membership, link type, channel and Zevunio destination.");
  }
  const { supabase } = await requireStudentUser("/ambassadors/growth");
  const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const result = await invoke(supabase, "create_campus_ambassador_tracking_link", {
    p_membership_id: membership.data,
    p_link_kind: kind.data,
    p_campaign_id: kind.data === "campaign" && campaign?.success ? campaign.data : null,
    p_channel: channel.data,
    p_destination_path: destination.data,
    p_expires_at: expiry,
  });
  const rows = Array.isArray(result.data) ? result.data : [];
  const code = rows[0] && typeof rows[0] === "object" && "public_code" in rows[0] ? String(rows[0].public_code) : "";
  if (result.error || !/^[a-f0-9]{36}$/.test(code)) notice(`/ambassadors/growth?membership=${membership.data}`, "A tracking link could not be created. Growth may be disabled or membership eligibility may have changed.");
  revalidatePath("/ambassadors/growth");
  redirect(`/ambassadors/growth?membership=${membership.data}&created=${code}`);
}

export async function revokeAmbassadorTrackingLinkAction(form: FormData) {
  const code = z.string().regex(/^[a-f0-9]{36}$/).safeParse(text(form, "public_code"));
  const membership = uuid.safeParse(text(form, "membership_id"));
  if (!code.success || !membership.success) notice("/ambassadors/growth", "Choose a valid tracking link.");
  const { supabase } = await requireStudentUser("/ambassadors/growth");
  const result = await invoke(supabase, "revoke_campus_ambassador_tracking_link", { p_public_code: code.data });
  if (result.error || result.data !== true) notice(`/ambassadors/growth?membership=${membership.data}`, "The link could not be revoked. Reload and verify its current status.");
  revalidatePath("/ambassadors/growth");
  notice(`/ambassadors/growth?membership=${membership.data}`, "Tracking link revoked.");
}

export async function reconcileAmbassadorImpactAction(form: FormData) {
  const membership = uuid.safeParse(text(form, "membership_id"));
  if (!membership.success) notice("/admin/ambassadors/growth", "Choose a valid membership.");
  const { supabase } = await requireAdministrator("/admin/ambassadors/growth");
  const result = await invoke(supabase, "admin_reconcile_campus_ambassador_impact", { p_membership: membership.data });
  if (result.error) notice("/admin/ambassadors/growth", "The selected impact ledger could not be reconciled.");
  revalidatePath("/admin/ambassadors/growth");
  notice("/admin/ambassadors/growth", `${typeof result.data === "number" ? result.data : 0} new verified contribution award(s) recorded.`);
}

export async function reverseAmbassadorImpactAction(form: FormData) {
  const award = uuid.safeParse(text(form, "award_id"));
  const reason = z.string().trim().min(8).max(1000).safeParse(text(form, "reason"));
  const idempotency = z.string().regex(/^[A-Za-z0-9:_-]{8,120}$/).safeParse(text(form, "idempotency_key"));
  if (!award.success || !reason.success || !idempotency.success) notice("/admin/ambassadors/growth", "Enter a valid award, review reason and idempotency key.");
  const { supabase } = await requireAdministrator("/admin/ambassadors/growth");
  const result = await invoke(supabase, "admin_reverse_campus_ambassador_impact_award", {
    p_award_id: award.data, p_reason: reason.data, p_idempotency_key: idempotency.data,
  });
  if (result.error || result.data !== true) notice("/admin/ambassadors/growth", "The award could not be reversed. Check whether a prior reversal already exists.");
  revalidatePath("/admin/ambassadors/growth");
  notice("/admin/ambassadors/growth", "A compensating Campus Impact Score entry was recorded.");
}
