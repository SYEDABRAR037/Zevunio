import { NextRequest, NextResponse } from "next/server";
import { privateResponseHeaders, requireStudentDirectoryClient } from "@/features/onboarding/server/directory-access";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 2) return NextResponse.json({ results: [] }, { headers: privateResponseHeaders });

  const { supabase, response } = await requireStudentDirectoryClient();
  if (response) return response;

  const requestedOffset = Number.parseInt(request.nextUrl.searchParams.get("offset") ?? "0", 10);
  const offset = Number.isInteger(requestedOffset) ? Math.max(0, Math.min(requestedOffset, 1000)) : 0;
  const { data, error } = await supabase.rpc("search_colleges", { p_query: query, p_limit: 12, p_offset: offset });
  if (error) {
    // Keep user search text and Supabase messages out of logs; the database
    // error code is enough to distinguish query cancellation from auth issues.
    console.error("Institution directory search RPC failed", { code: error.code ?? "unknown" });
    return NextResponse.json({ error: "We couldn’t search institutions right now. Try again." }, { status: 503, headers: privateResponseHeaders });
  }

  return NextResponse.json({ results: data ?? [], nextOffset: (data?.length ?? 0) === 12 ? offset + 12 : null }, { headers: privateResponseHeaders });
}
