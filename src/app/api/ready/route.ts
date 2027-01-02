import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export function GET() {
  const configured = Boolean(process.env.NEXT_PUBLIC_APP_URL && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return NextResponse.json({ status: configured ? "configured" : "not_configured" }, { status: configured ? 200 : 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
