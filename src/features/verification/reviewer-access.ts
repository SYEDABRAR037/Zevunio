import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AccessDataUnavailableError } from "@/features/auth/server/access";

async function inspectReviewerAccess() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string") return { supabase, userId: null, canReview: false };

  const { data: canReview, error: capabilityError } = await supabase.rpc("current_user_can_review_verifications");
  if (capabilityError) throw new AccessDataUnavailableError();
  return { supabase, userId, canReview: canReview === true };
}

export async function getReviewerContext() {
  const access = await inspectReviewerAccess();
  return access.userId && access.canReview ? { supabase: access.supabase, userId: access.userId } : null;
}

export async function requireReviewer(returnPath = "/admin/verifications") {
  const access = await inspectReviewerAccess();
  if (!access.userId) redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  if (!access.canReview) redirect("/admin");
  return { supabase: access.supabase, userId: access.userId };
}
