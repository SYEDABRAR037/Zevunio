import { authenticateExportRequest, privateJson, readBoundedJson } from "@/features/privacy/server/export-http";
import { hasRecentAuthentication, privacyOperationGate } from "@/features/privacy/server/execution-gates";
import { preparePersonalDataExport } from "@/features/privacy/server/export-lifecycle";
import { createPersonalExportAdapters } from "@/features/privacy/server/supabase-adapters";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function POST(request: Request) {
  const gate = privacyOperationGate("personal_data_export");
  if (!gate.allowed) return privateJson({ error: "Personal-data export is currently unavailable." }, 404);
  const context = await authenticateExportRequest(request);
  if (!context) return privateJson({ error: "Sign in again to request a personal data export." }, 401);
  if (!hasRecentAuthentication(context.claims)) return privateJson({ error: "Sign in again before requesting a personal data export." }, 403);
  const body = await readBoundedJson(request);
  if (!body || typeof body.idempotency_key !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(body.idempotency_key)) {
    return privateJson({ error: "A valid export request is required." }, 400);
  }

  const adapters = createPersonalExportAdapters();
  const { source, ...lifecycleAdapters } = adapters;
  try {
    const result = await preparePersonalDataExport({
      enabled: gate.allowed,
      policyApproved: gate.allowed,
      policyVersion: gate.policyVersion,
      claims: context.claims,
      subjectUserId: context.userId,
      source: () => source.load(context.userId),
      idempotencyKey: body.idempotency_key,
      ...lifecycleAdapters,
    });
    return privateJson(result, result.status === "ready" && !result.duplicate ? 201 : 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/rate limit/i.test(message)) return privateJson({ error: "The export request limit has been reached. Try again later." }, 429);
    if (/recent authentication/i.test(message)) return privateJson({ error: "Sign in again before requesting an export." }, 403);
    return privateJson({ error: "Your export could not be prepared. Please try again later." }, 503);
  }
}
