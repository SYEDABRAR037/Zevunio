import { NextRequest, NextResponse } from "next/server";
import { getReviewerContext } from "@/features/verification/reviewer-access";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 2) return NextResponse.json({ results: [] }, { headers });
  const reviewer = await getReviewerContext();
  if (!reviewer) return NextResponse.json({ error: "Authorised reviewer access is required." }, { status: 403, headers });
  const { data, error } = await reviewer.supabase.rpc("search_colleges", { p_query: query, p_limit: 12, p_offset: 0 });
  if (error) return NextResponse.json({ error: "We couldn’t search institutions right now. Try again." }, { status: 503, headers });
  return NextResponse.json({ results: data ?? [] }, { headers });
}
