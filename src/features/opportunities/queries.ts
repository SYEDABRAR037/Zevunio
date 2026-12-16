import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { OpportunityDisplayRow, OpportunityFilters, OpportunitySearchRow } from "./types";

type Client = SupabaseClient<Database>;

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
  const bannerPaths = [...new Set(rows.map((row) => row.banner_path).filter((path): path is string => Boolean(path)))];
  const [hostNamesResult, bannerUrlsResult] = await Promise.all([
    supabase.from("opportunities").select("id,host_name,organisation_id").in("id", rows.map((row) => row.id)),
    bannerPaths.length ? supabase.storage.from("opportunity-banners").createSignedUrls(bannerPaths, 180) : Promise.resolve({ data: [], error: null }),
  ]);
  const hostNames = hostNamesResult.data;
  const hostNameById = new Map((hostNames ?? []).map((row) => [row.id, row.host_name]));
  const bannerUrlByPath = new Map((bannerUrlsResult.data ?? []).flatMap((item) => item.signedUrl && item.path ? [[item.path, item.signedUrl] as const] : []));
  return {
    rows: rows.map((row): OpportunityDisplayRow => ({
      ...row,
      host_name: row.organisation_id ? row.host_name : (hostNameById.get(row.id) ?? row.host_name),
      banner_url: row.banner_path ? bannerUrlByPath.get(row.banner_path) ?? null : null,
    })),
    error,
  };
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
