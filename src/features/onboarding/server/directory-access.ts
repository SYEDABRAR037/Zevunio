import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const privateResponseHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

export async function requireStudentDirectoryClient() {
  const supabase = await createSupabaseServerClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || !userId) {
    return { response: NextResponse.json({ error: "Sign in to search the directory." }, { status: 401, headers: privateResponseHeaders }) };
  }

  const { data: roles, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const canSearchDirectory = roles?.some(({ role }) => role === "student" || role === "moderator" || role === "administrator");
  if (roleError || !canSearchDirectory) {
    return { response: NextResponse.json({ error: "A student or authorised reviewer account is required to search the directory." }, { status: 403, headers: privateResponseHeaders }) };
  }

  return { supabase, response: null };
}
