import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getReviewerContext() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (error || typeof userId !== "string") return null;

  const { data: roles, error: rolesError } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (rolesError || !roles?.some(({ role }) => role === "moderator" || role === "administrator")) return null;
  return { supabase, userId };
}

export async function requireReviewer(returnPath = "/admin/verifications") {
  const context = await getReviewerContext();
  if (!context) redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  return context;
}
