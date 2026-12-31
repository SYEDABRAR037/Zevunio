import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { buildAmbassadorCertificatePdf } from "@/features/ambassadors/server/certificate-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const certificateData = z.object({
  certificate_number: z.string().min(8).max(80),
  recipient: z.string().min(2).max(100),
  type: z.string().min(3).max(40),
  issued_at: z.string().datetime(),
  programme: z.string().min(2).max(160),
  cohort: z.string().min(2).max(160),
  programme_start: z.string().datetime(),
  programme_end: z.string().datetime(),
  description: z.string().min(3).max(160),
  issuer: z.literal("Zevunio"),
  tagline: z.literal("Discover beyond your campus."),
});

const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

type RpcClient = {
  rpc(name: string, args: Record<string, unknown>): Promise<{
    data: unknown;
    error: { message: string } | null;
  }>;
};

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/mobile/ambassadors/certificates/[id]">,
) {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._~-]{32,8192})$/.exec(authorization);
  const { id } = await context.params;

  if (!match) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: privateHeaders });
  }
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Certificate not found." }, { status: 404, headers: privateHeaders });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: "Certificate service is unavailable." }, { status: 503, headers: privateHeaders });
  }

  const token = match[1];
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(10_000);
        const inherited = init?.signal ?? (input instanceof Request ? input.signal : null);
        return fetch(input, {
          ...init,
          signal: inherited ? AbortSignal.any([inherited, timeout]) : timeout,
        });
      },
    },
  });

  try {
    const { data: identity, error: identityError } = await supabase.auth.getUser(token);
    if (identityError || !identity.user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: privateHeaders });
    }

    const result = await (supabase as unknown as RpcClient).rpc(
      "my_campus_ambassador_certificate_pdf_data",
      { p_certificate: id },
    );
    if (result.error) {
      return NextResponse.json({ error: "Certificate service is temporarily unavailable." }, { status: 503, headers: privateHeaders });
    }
    if (!result.data) {
      return NextResponse.json({ error: "An issued certificate was not found." }, { status: 404, headers: privateHeaders });
    }
    const parsed = certificateData.safeParse(result.data);
    if (!parsed.success) {
      return NextResponse.json({ error: "Certificate data could not be validated." }, { status: 503, headers: privateHeaders });
    }

    const bytes = buildAmbassadorCertificatePdf(parsed.data);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        ...privateHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="zevunio-certificate-${id}.pdf"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Certificate service is temporarily unavailable." }, { status: 503, headers: privateHeaders });
  }
}
