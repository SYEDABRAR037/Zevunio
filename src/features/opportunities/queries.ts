import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { OpportunityCardData, OpportunityDashboardRow, OpportunityDisplayRow, OpportunityFilters, OpportunitySearchRow } from "./types";

type Client = SupabaseClient<Database>;
type DashboardSectionName = "recommended" | "closing" | "recent" | "upcoming";

async function attachBannerUrls<T extends { id: string; banner_path: string | null }>(supabase: Client, rows: T[]) {
  const bannerPaths = [...new Set(rows.map((row) => row.banner_path).filter((path): path is string => Boolean(path)))];
  const bannerRows = rows.filter((row) => row.banner_path);
  const [bannerUrlsResult, bannerAltResult] = await Promise.all([
    bannerPaths.length
      ? supabase.storage.from("opportunity-banners").createSignedUrls(bannerPaths, 180)
      : Promise.resolve({ data: [], error: null }),
    bannerRows.length
      ? supabase.from("opportunities").select("id,banner_alt_text").in("id", bannerRows.map(({ id }) => id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (bannerUrlsResult.error || bannerAltResult.error) throw new Error("Opportunity banner access could not be resolved.");
  const bannerUrlByPath = new Map((bannerUrlsResult.data ?? []).flatMap((item) => item.signedUrl && item.path ? [[item.path, item.signedUrl] as const] : []));
  const altById = new Map((bannerAltResult.data ?? []).map((item) => [item.id, item.banner_alt_text]));
  return rows.map((row) => ({ ...row, banner_url: row.banner_path ? bannerUrlByPath.get(row.banner_path) ?? null : null, banner_alt_text: row.banner_path ? altById.get(row.id) ?? null : null }));
}

export async function searchOpportunities(supabase: Client, filters: OpportunityFilters = {}) {
  const { data, error } = await supabase.rpc("search_opportunities", {
    p_query: filters.query?.trim() || undefined,
    p_category_id: filters.categoryId || undefined,
    p_opportunity_type_id: filters.typeId || undefined,
    p_participation_format: filters.format,
    p_state: filters.state?.trim() || undefined,
    p_city: filters.city?.trim() || undefined,
    p_free_only: filters.pricing === "free",
    p_registration_status: filters.registrationStatus ?? "all",
    p_event_from: filters.eventFrom || undefined,
    p_event_to: filters.eventTo || undefined,
    p_participation_mode: filters.participationMode,
    p_sort: filters.sort ?? "recommended",
    p_page_size: Math.min(50, Math.max(1, filters.pageSize ?? 12)),
    p_offset: Math.min(5000, Math.max(0, filters.offset ?? 0)),
    p_opportunity_id: filters.opportunityId,
    p_paid_only: filters.pricing === "paid",
    p_registration_deadline_from: filters.registrationDeadlineFrom || undefined,
    p_registration_deadline_to: filters.registrationDeadlineTo || undefined,
  });
  const rows = (data ?? []) as OpportunitySearchRow[];
  if (error || rows.length === 0) return { rows: rows as OpportunityDisplayRow[], error };
  return {
    rows: await attachBannerUrls(supabase, rows) as OpportunityDisplayRow[],
    error,
  };
}

export async function getOpportunityDashboard(supabase: Client) {
  const { data, error } = await supabase.rpc("get_opportunity_dashboard");
  const rows = (data ?? []) as OpportunityDashboardRow[];
  const sections: Record<DashboardSectionName, OpportunityCardData[]> = {
    recommended: [],
    closing: [],
    recent: [],
    upcoming: [],
  };
  if (error || rows.length === 0) return { ...sections, error };

  const cardRows = await attachBannerUrls(supabase, rows);
  for (const row of cardRows) {
    if (!Object.hasOwn(sections, row.section)) throw new Error("The opportunity dashboard returned an unknown section.");
    sections[row.section as DashboardSectionName].push({
      id: row.id,
      title: row.title,
      category_name: row.category_name,
      opportunity_type_name: row.opportunity_type_name,
      host_name: row.host_name,
      host_is_verified: row.host_is_verified,
      banner_path: row.banner_path,
      state: row.state,
      city: row.city,
      participation_format: row.participation_format,
      registration_deadline: row.registration_deadline,
      registration_fee: row.registration_fee,
      currency_code: row.currency_code,
      participation_mode: row.participation_mode,
      minimum_team_size: row.minimum_team_size,
      maximum_team_size: row.maximum_team_size,
      has_self_assessed_eligibility: row.has_self_assessed_eligibility,
      registration_state: row.registration_state,
      reasons: row.reasons,
      banner_url: row.banner_url,
      banner_alt_text: row.banner_alt_text,
    });
  }
  return { ...sections, error };
}

export async function getDiscoveryTaxonomy(supabase: Client) {
  const [categories, types, states] = await Promise.all([
    supabase.from("categories").select("id,name,slug,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("opportunity_types").select("id,name,slug,category_id,sort_order").eq("is_active", true).order("sort_order"),
    supabase.from("indian_states").select("name").order("name"),
  ]);
  return {
    categories: categories.data ?? [],
    types: types.data ?? [],
    states: states.data ?? [],
    error: categories.error ?? types.error ?? states.error,
  };
}

export async function getSavedOpportunityIds(supabase: Client, userId: string) {
  const { data } = await supabase.from("saved_opportunities").select("opportunity_id").eq("user_id", userId);
  return new Set((data ?? []).map((row) => row.opportunity_id));
}

export type SearchResult = Awaited<ReturnType<typeof searchOpportunities>>;
