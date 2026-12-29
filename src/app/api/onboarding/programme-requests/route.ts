import { NextRequest, NextResponse } from "next/server";
import { privateResponseHeaders, requireStudentDirectoryClient } from "@/features/onboarding/server/directory-access";

export const dynamic = "force-dynamic";

const allowedDisciplines = new Set([
  "engineering", "science", "commerce", "arts", "management", "law", "medicine",
  "design", "architecture", "education", "humanities", "other",
]);

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  let expectedOrigin = "";
  try {
    expectedOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "").origin;
  } catch {
    expectedOrigin = "";
  }
  if (!expectedOrigin || origin !== expectedOrigin || request.headers.get("host") !== new URL(expectedOrigin).host) {
    return NextResponse.json({ error: "This request could not be verified. Reload the page and try again." }, { status: 403, headers: privateResponseHeaders });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 4_096) {
    return NextResponse.json({ error: "The request is too large." }, { status: 413, headers: privateResponseHeaders });
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "Send the request using the provided form." }, { status: 415, headers: privateResponseHeaders });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "The request details could not be read." }, { status: 400, headers: privateResponseHeaders });
  }

  if (payload === null || typeof payload !== "object") {
    return NextResponse.json({ error: "Enter a programme name and choose its broad discipline." }, { status: 400, headers: privateResponseHeaders });
  }

  const { collegeId, programmeName, discipline } = payload as Record<string, unknown>;
  const name = typeof programmeName === "string" ? programmeName.trim() : "";
  if (typeof collegeId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(collegeId)
    || name.length < 3 || name.length > 160 || typeof discipline !== "string" || !allowedDisciplines.has(discipline)) {
    return NextResponse.json({ error: "Enter a programme name and choose its broad discipline." }, { status: 400, headers: privateResponseHeaders });
  }

  const { supabase, response } = await requireStudentDirectoryClient();
  if (response) return response;

  const { data: requestId, error } = await supabase.rpc("submit_academic_programme_request", {
    p_college_id: collegeId,
    p_name: name,
    p_discipline: discipline,
  });
  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "22023" ? 400 : 409;
    return NextResponse.json({ error: "We couldn’t submit this request. It may already be listed or under review." }, { status, headers: privateResponseHeaders });
  }

  return NextResponse.json({ message: `Programme request submitted for reviewer checks. It will not be added automatically.${requestId ? ` Reference ${requestId.slice(0, 8)}.` : ""}` }, { headers: privateResponseHeaders });
}
