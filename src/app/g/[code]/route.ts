import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTrustedSiteOrigin } from "@/lib/auth/redirects";

type GrowthRpcClient = {
  rpc(name: string, args: Record<string, string>): Promise<{ data: unknown; error: unknown }>;
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request: Request, context: RouteContext<"/g/[code]">) {
  const { code } = await context.params;
  const unavailable = () => new Response("This Zevunio link is unavailable or has expired.", {
    status: 404,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
  if (!/^[a-f0-9]{36}$/.test(code)) return unavailable();

  const supabase = await createSupabaseServerClient();
  const result = await (supabase as unknown as GrowthRpcClient).rpc("resolve_campus_ambassador_tracking_link", { p_code: code });
  if (result.error) return new Response("Zevunio link service is temporarily unavailable.", {
    status: 503,
    headers: { "Cache-Control": "private, no-store", "Retry-After": "30", "X-Content-Type-Options": "nosniff" },
  });
  const row = Array.isArray(result.data) ? result.data[0] as Record<string, unknown> | undefined : undefined;
  if (!row || typeof row.referral_code !== "string" || !/^ZEV-[A-F0-9]{16}$/.test(row.referral_code)
    || typeof row.tracking_code !== "string" || !/^[a-f0-9]{36}$/.test(row.tracking_code)
    || typeof row.destination_path !== "string"
    || !( ["/signup/student", "/explore"].includes(row.destination_path) || /^\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(row.destination_path))) {
    return unavailable();
  }

  const destination = new URL(row.destination_path, getTrustedSiteOrigin());
  if (row.destination_path === "/signup/student") destination.searchParams.set("ref", row.referral_code);
  const response = NextResponse.redirect(destination, 303);
  const maxAge = 60 * 60 * 24 * 90;
  const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, maxAge, path: "/signup" };
  response.cookies.set("zevunio_ambassador_tracking", row.tracking_code, cookieOptions);
  response.cookies.set("zevunio_ambassador_referral", row.referral_code, cookieOptions);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
