import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.types";

const SUPABASE_SERVER_REQUEST_TIMEOUT_MS = 10_000;

const fetchWithTimeout: typeof fetch = (input, init) => {
  const inheritedSignal = init?.signal ?? (input instanceof Request ? input.signal : null);
  const timeoutSignal = AbortSignal.timeout(SUPABASE_SERVER_REQUEST_TIMEOUT_MS);
  const signal = inheritedSignal
    ? AbortSignal.any([inheritedSignal, timeoutSignal])
    : timeoutSignal;

  return fetch(input, { ...init, signal });
};

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error("Missing public Supabase URL or publishable key.");
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. A middleware or Route Handler
          // should refresh sessions when the application adds authenticated routes.
        }
      },
    },
    global: { fetch: fetchWithTimeout },
  });
}
