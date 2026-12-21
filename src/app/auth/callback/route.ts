import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSafeReturnPath, getTrustedSiteOrigin } from "@/lib/auth/redirects";
import type { Database } from "@/types/database.types";

type CookieMutation = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

function redirectWithoutCaching(url: URL, cookies: CookieMutation[] = [], headers: Record<string, string> = {}) {
  const response = NextResponse.redirect(url);
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  for (const cookie of cookies) response.cookies.set(cookie.name, cookie.value, cookie.options);
  return response;
}

export async function GET(request: NextRequest) {
  const destination = getSafeReturnPath(request.nextUrl.searchParams.get("next"));
  const trustedOrigin = getTrustedSiteOrigin();
  const code = request.nextUrl.searchParams.get("code");

  if (!code) {
    return redirectWithoutCaching(new URL("/login?authError=callback", trustedOrigin));
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return redirectWithoutCaching(new URL("/login?authError=callback", trustedOrigin));
  }

  const cookieMutations: CookieMutation[] = [];
  let authHeaders: Record<string, string> = {};
  const supabase = createServerClient<Database>(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const cookie of cookiesToSet) {
          request.cookies.set(cookie.name, cookie.value);
          cookieMutations.push(cookie);
        }
        authHeaders = headers;
      },
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return redirectWithoutCaching(new URL("/login?authError=callback", trustedOrigin), cookieMutations, authHeaders);
  }

  const { data, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !data?.claims?.sub) {
    await supabase.auth.signOut();
    return redirectWithoutCaching(new URL("/login?authError=callback", trustedOrigin), cookieMutations, authHeaders);
  }

  return redirectWithoutCaching(new URL(destination, trustedOrigin), cookieMutations, authHeaders);
}
