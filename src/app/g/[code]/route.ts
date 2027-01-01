import { NextResponse, type NextRequest } from "next/server";
import { getTrustedSiteOrigin } from "@/lib/auth/redirects";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TrackingResolution = {
  referral_code?: unknown;
  tracking_code?: unknown;
  destination_path?: unknown;
};

type RpcClient = {
  rpc(name: string, args: Record<string, unknown>): Promise<{
    data: unknown;
    error: { message: string } | null;
  }>;
};

const noStoreHeaders = {
  "Cache-Control": "private, no-store",
  "Content-Type": "text/html; charset=utf-8",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

function unavailable(status: 404 | 503) {
  return new NextResponse(
    "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>Link unavailable · Zevunio</title><main><h1>This Zevunio link is unavailable or has expired.</h1><p>Return to Zevunio and request a current invitation.</p></main></html>",
    { status, headers: noStoreHeaders },
  );
}

function validDestinationPath(value: unknown): value is string {
  return typeof value === "string" && (
    value === "/signup/student" ||
    value === "/explore" ||
    /^\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export async function GET(
  _request: NextRequest,
  context: RouteContext<"/g/[code]">,
) {
  const { code } = await context.params;
  if (!/^[a-f0-9]{36}$/.test(code)) return unavailable(404);

  try {
    const supabase = await createSupabaseServerClient();
    const result = await (supabase as unknown as RpcClient).rpc(
      "resolve_campus_ambassador_tracking_link",
      { p_code: code },
    );
    if (result.error) return unavailable(503);

    const rows = Array.isArray(result.data)
      ? result.data
      : result.data
        ? [result.data]
        : [];
    const row = rows[0] as TrackingResolution | undefined;
    const referral = typeof row?.referral_code === "string" &&
        /^ZEV-[A-F0-9]{16}$/.test(row.referral_code)
      ? row.referral_code
      : null;
    const tracking = typeof row?.tracking_code === "string" &&
        /^[a-f0-9]{36}$/.test(row.tracking_code)
      ? row.tracking_code
      : null;
    if (!referral || !tracking || !validDestinationPath(row?.destination_path)) {
      return unavailable(404);
    }

    const destination = new URL(row.destination_path, getTrustedSiteOrigin());
    if (row.destination_path === "/signup/student") {
      destination.searchParams.set("ref", referral);
      destination.searchParams.set("ambassador", tracking);
    }

    const response = NextResponse.redirect(destination, {
      status: 303,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    });
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      maxAge: 15 * 60,
      path: "/signup",
    };
    response.cookies.set("zevunio_ambassador_referral", referral, cookieOptions);
    response.cookies.set("zevunio_ambassador_tracking", tracking, cookieOptions);
    return response;
  } catch {
    return unavailable(503);
  }
}
