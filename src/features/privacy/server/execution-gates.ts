import "server-only";

export type PrivacyOperation = "account_erasure" | "personal_data_export" | "production_media_intake";
export type PrivacyGateResult =
  | { allowed: true; policyVersion: string }
  | { allowed: false; code: "operation_disabled" | "policy_unapproved" | "policy_version_missing" };

const CONFIG: Record<PrivacyOperation, { enabled: string; approved: string; version: string }> = {
  account_erasure: {
    enabled: "ZEVUNIO_ACCOUNT_ERASURE_EXECUTION_ENABLED",
    approved: "ZEVUNIO_ACCOUNT_ERASURE_POLICY_APPROVED",
    version: "ZEVUNIO_ACCOUNT_ERASURE_POLICY_VERSION",
  },
  personal_data_export: {
    enabled: "ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED",
    approved: "ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED",
    version: "ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_VERSION",
  },
  production_media_intake: {
    enabled: "ZEVUNIO_PRODUCTION_MEDIA_INTAKE_ENABLED",
    approved: "ZEVUNIO_MEDIA_SECURITY_POLICY_APPROVED",
    version: "ZEVUNIO_MEDIA_SECURITY_POLICY_VERSION",
  },
};

/** Fail-closed process gate. A true runtime switch alone can never authorize an operation. */
export function privacyOperationGate(operation: PrivacyOperation, env: NodeJS.ProcessEnv = process.env): PrivacyGateResult {
  const config = CONFIG[operation];
  if (env[config.enabled] !== "true") return { allowed: false, code: "operation_disabled" };
  if (env[config.approved] !== "true") return { allowed: false, code: "policy_unapproved" };
  const policyVersion = env[config.version]?.trim();
  if (!policyVersion || !/^[a-zA-Z0-9._-]{1,80}$/.test(policyVersion)) {
    return { allowed: false, code: "policy_version_missing" };
  }
  return { allowed: true, policyVersion };
}

/**
 * Use only with claims returned by Supabase's server-verified getClaims().
 * A browser-provided timestamp or session object is never an authorization
 * input. The default window matches the existing privacy-request policy.
 */
export function hasRecentAuthentication(
  verifiedClaims: Record<string, unknown>,
  nowSeconds = Math.floor(Date.now() / 1000),
  maximumAgeSeconds = 900,
): boolean {
  if (!Number.isSafeInteger(nowSeconds) || !Number.isSafeInteger(maximumAgeSeconds) || maximumAgeSeconds <= 0) return false;
  // Supabase access tokens carry AMR entries rather than a required auth_time.
  // Match the existing database privacy-authentication method allowlist.
  const timestamps: number[] = [];
  if (typeof verifiedClaims.auth_time === "number" && Number.isSafeInteger(verifiedClaims.auth_time)) {
    timestamps.push(verifiedClaims.auth_time);
  }
  if (Array.isArray(verifiedClaims.amr)) {
    for (const entry of verifiedClaims.amr) {
      if (!entry || typeof entry !== "object") continue;
      const { method, timestamp } = entry as Record<string, unknown>;
      if (typeof method === "string" && ["password", "otp", "magiclink", "oauth", "sso", "totp"].includes(method)
        && typeof timestamp === "number" && Number.isSafeInteger(timestamp)) timestamps.push(timestamp);
    }
  }
  return timestamps.some((timestamp) => timestamp >= 0 && timestamp <= nowSeconds && nowSeconds - timestamp <= maximumAgeSeconds);
}

/** Bind a privacy operation to the verified subject, never request input. */
export function verifiedSubjectOwnsRecord(verifiedClaims: Record<string, unknown>, subjectUserId: string): boolean {
  return typeof verifiedClaims.sub === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subjectUserId)
    && verifiedClaims.sub.toLowerCase() === subjectUserId.toLowerCase();
}
