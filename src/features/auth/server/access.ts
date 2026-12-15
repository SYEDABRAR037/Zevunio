import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function requireAuthenticatedUser(returnPath = "/dashboard") {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) {
    const loginUrl = new URLSearchParams({ next: returnPath });
    redirect(`/login?${loginUrl.toString()}`);
  }

  return {
    supabase,
    userId,
    email: typeof data?.claims?.email === "string" ? data.claims.email : "",
  };
}
