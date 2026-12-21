import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (query.length < 2) return NextResponse.json({ results: [] }, { headers });
  const supabase = await createSupabaseServerClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || typeof userId !== "string") return NextResponse.json({ error: "Sign in to search institutions." }, { status: 401, headers });
  const { data: memberships, error: membershipError } = await supabase.from("organisation_members").select("organisation_id").eq("user_id", userId).limit(1);
  if (membershipError) return NextResponse.json({ error: "Institution search is temporarily unavailable." }, { status: 503, headers });
  if (!memberships?.length) return NextResponse.json({ error: "An organisation workspace is required." }, { status: 403, headers });
  const { data, error } = await supabase.rpc("search_colleges", { p_query: query, p_limit: 8, p_offset: 0 });
  if (error) return NextResponse.json({ error: "Institution search is temporarily unavailable." }, { status: 503, headers });
  return NextResponse.json({ results: (data ?? []).map(({ id, name, city, district, state }) => ({ id, name, city, district, state })) }, { headers });
}
