import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireStudentUser } from "@/features/auth/server/access";
import { buildAmbassadorCertificatePdf } from "@/features/ambassadors/server/certificate-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const certificateData = z.object({ certificate_number: z.string().min(8).max(80), recipient: z.string().min(2).max(100), type: z.string().min(3).max(40), issued_at: z.string().datetime(), programme: z.string().min(2).max(160), cohort: z.string().min(2).max(160), programme_start: z.string().datetime(), programme_end: z.string().datetime(), description: z.string().min(3).max(160), issuer: z.literal("Zevunio"), tagline: z.literal("Discover beyond your campus.") });
type RpcClient = { rpc(name: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { message: string } | null }> };

export async function GET(_request: NextRequest, context: RouteContext<"/api/ambassadors/certificates/[id]">) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Certificate not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const { supabase } = await requireStudentUser(`/api/ambassadors/certificates/${id}`);
  const result = await (supabase as unknown as RpcClient).rpc("my_campus_ambassador_certificate_pdf_data", { p_certificate: id });
  if (result.error || !result.data) return NextResponse.json({ error: "An issued certificate was not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const parsed = certificateData.safeParse(result.data);
  if (!parsed.success) return NextResponse.json({ error: "Certificate data could not be validated." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  const bytes = buildAmbassadorCertificatePdf(parsed.data);
  return new NextResponse(new Uint8Array(bytes), { status: 200, headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="zevunio-certificate-${id}.pdf"`,
    "Cache-Control": "private, no-store, max-age=0",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  } });
}
