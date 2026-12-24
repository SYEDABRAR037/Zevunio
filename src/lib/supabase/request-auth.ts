import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export type SupabaseRequestContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
  transport: "bearer" | "cookie";
};

/**
 * Resolves either the existing same-origin SSR cookie session or a native
 * bearer access token. The bearer is verified by Supabase Auth and all data
 * operations remain user-scoped, so PostgreSQL RLS still applies.
 */
export async function createSupabaseRequestContext(request: Request): Promise<SupabaseRequestContext | null> {
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.match(/^Bearer ([A-Za-z0-9._~-]+)$/);
  if (authorization && !bearer) return null;

  if (bearer) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !publishableKey || publishableKey.startsWith("sb_secret_")) return null;
    const supabase = createClient<Database>(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${bearer[1]}` } },
    });
    const { data, error } = await supabase.auth.getUser(bearer[1]);
    if (error || !data.user?.id) return null;
    return { supabase, userId: data.user.id, transport: "bearer" };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string") return null;
  return { supabase, userId, transport: "cookie" };
}
