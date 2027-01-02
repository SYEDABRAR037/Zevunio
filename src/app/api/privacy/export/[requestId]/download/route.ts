import { authenticateExportRequest, PRIVATE_RESPONSE_HEADERS, privateJson, readBoundedJson } from "@/features/privacy/server/export-http";
import { privacyOperationGate } from "@/features/privacy/server/execution-gates";
import { consumePersonalDataExport } from "@/features/privacy/server/export-lifecycle";
import { createPersonalExportAdapters } from "@/features/privacy/server/supabase-adapters";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ requestId: string }> }) {
  const gate = privacyOperationGate("personal_data_export");
  if (!gate.allowed) return privateJson({ error: "Personal-data export is currently unavailable." }, 404);
  const auth = await authenticateExportRequest(request);
  if (!auth) return privateJson({ error: "Sign in again to download your export." }, 401);
  const { requestId } = await context.params;
  const body = await readBoundedJson(request);
  if (!body || typeof body.capability !== "string") return privateJson({ error: "The export capability is invalid or expired." }, 400);
  try {
    const payload = await consumePersonalDataExport({
      enabled: gate.allowed,
      policyApproved: gate.allowed,
      claims: auth.claims,
      subjectUserId: auth.userId,
      requestId,
      capability: body.capability,
      ...createPersonalExportAdapters(),
    });
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...PRIVATE_RESPONSE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="zevunio-personal-data-export-v1.json"',
      },
    });
  } catch {
    return privateJson({ error: "The export capability is invalid or expired." }, 404);
  }
}
