import { NextRequest, NextResponse } from "next/server";
import { privateResponseHeaders, requireStudentDirectoryClient } from "@/features/onboarding/server/directory-access";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 1) return NextResponse.json({ results: [] }, { headers: privateResponseHeaders });
  const { supabase, response } = await requireStudentDirectoryClient();
  if (response) return response;
  const streamsOnly = request.nextUrl.searchParams.get("streams") === "1";
  const { data, error } = await supabase.rpc("search_academic_courses", { p_query: query, p_streams_only: streamsOnly });
  if (error) return NextResponse.json({ error: "We couldn’t search courses right now. Try again." }, { status: 503, headers: privateResponseHeaders });
  return NextResponse.json({ results: data ?? [] }, { headers: privateResponseHeaders });
}
