import { NextRequest, NextResponse } from "next/server";
import { privateResponseHeaders, requireStudentDirectoryClient } from "@/features/onboarding/server/directory-access";

export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  const collegeId = request.nextUrl.searchParams.get("collegeId") ?? "";
  if (query.length < 2 || !uuidPattern.test(collegeId)) {
    return NextResponse.json({ results: [] }, { headers: privateResponseHeaders });
  }

  const { supabase, response } = await requireStudentDirectoryClient();
  if (response) return response;

  const { data, error } = await supabase.rpc("search_academic_branches", { p_query: query, p_college_id: collegeId });
  if (error) return NextResponse.json({ error: "We couldn’t search programmes right now. Try again." }, { status: 503, headers: privateResponseHeaders });

  return NextResponse.json({ results: data ?? [] }, { headers: privateResponseHeaders });
}
