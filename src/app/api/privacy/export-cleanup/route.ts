import { timingSafeEqual } from "node:crypto";
import { cleanupExpiredPersonalExports } from "@/features/privacy/server/export-lifecycle";
import { privacyOperationGate } from "@/features/privacy/server/execution-gates";
import { privateJson } from "@/features/privacy/server/export-http";
import { createPersonalExportAdapters } from "@/features/privacy/server/supabase-adapters";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

function authorizedWorker(request: Request): boolean {
  const configured = process.env.ZEVUNIO_PRIVACY_WORKER_TOKEN;
  const supplied = request.headers.get("authorization");
  if (!configured || configured.length < 32 || !supplied || !/^Bearer [A-Za-z0-9_-]{32,256}$/.test(supplied)) return false;
  const expected = Buffer.from(`Bearer ${configured}`, "utf8");
  const actual = Buffer.from(supplied, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Scheduled service entry point. Both the policy gate and a server-only job token are required. */
export async function POST(request: Request) {
  if (!privacyOperationGate("personal_data_export").allowed) {
    return privateJson({ error: "Privacy cleanup is currently unavailable." }, 404);
  }
  if (!authorizedWorker(request)) return privateJson({ error: "Worker authorization is required." }, 401);
  if (request.body) return privateJson({ error: "A request body is not accepted." }, 400);

  try {
    const result = await cleanupExpiredPersonalExports({ limit: 100, ...createPersonalExportAdapters() });
    return privateJson(result);
  } catch {
    return privateJson({ error: "Privacy cleanup could not be completed." }, 503);
  }
}
