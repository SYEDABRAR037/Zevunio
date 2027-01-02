import "server-only";

import { createSupabaseRequestContext } from "@/lib/supabase/request-auth";
import { parseAuthorizationHeader, isUploadOriginAccepted } from "@/lib/supabase/request-auth-header.mjs";

export const PRIVATE_RESPONSE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
} as const;

export type ExportHttpContext = {
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseRequestContext>>>["supabase"];
  userId: string;
  claims: Record<string, unknown>;
};

export async function authenticateExportRequest(request: Request): Promise<ExportHttpContext | null> {
  const authorization = parseAuthorizationHeader(request.headers.get("authorization"));
  if (authorization.kind === "invalid") return null;
  if (!isUploadOriginAccepted({
    authorizationHeader: request.headers.get("authorization"),
    configuredOrigin: process.env.NEXT_PUBLIC_APP_URL,
    requestOrigin: request.headers.get("origin"),
  })) return null;
  const context = await createSupabaseRequestContext(request);
  if (!context) return null;
  const { data, error } = await context.supabase.auth.getClaims(authorization.kind === "bearer" ? authorization.token : undefined);
  const claims = data?.claims;
  if (error || !claims || typeof claims.sub !== "string" || claims.sub !== context.userId) return null;
  return { supabase: context.supabase, userId: context.userId, claims: claims as Record<string, unknown> };
}

export async function readBoundedJson(request: Request, maximumBytes = 4096): Promise<Record<string, unknown> | null> {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maximumBytes)) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const combined = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength; }
    const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(combined));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function privateJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: PRIVATE_RESPONSE_HEADERS });
}
