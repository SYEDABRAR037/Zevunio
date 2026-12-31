import { NextResponse } from "next/server";
import { requireOpportunityStudent } from "@/features/opportunities/access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  if (query.length < 2) return NextResponse.json({ results: [] }, { headers });
  try {
    const { supabase } = await requireOpportunityStudent("/opportunities/submit");
    const { data, error } = await supabase.rpc("search_colleges", { p_query: query, p_limit: 8, p_offset: 0 });
    if (error) return NextResponse.json({ error: "Institution search is temporarily unavailable." }, { status: 503, headers });
    return NextResponse.json({ results: (data ?? []).map(({ id, name, city, district, state }) => ({ id, name, city, district, state })) }, { headers });
  } catch {
    return NextResponse.json({ error: "Institution search is temporarily unavailable." }, { status: 503, headers });
  }
}
