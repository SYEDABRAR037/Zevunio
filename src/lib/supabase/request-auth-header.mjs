/**
 * @typedef {{ kind: "absent" } | { kind: "invalid" } | { kind: "bearer", token: string }} ParsedAuthorizationHeader
 */

/**
 * Parses an HTTP Authorization header without treating an empty or malformed
 * value as an absent header. Bearer token syntax follows RFC 6750's b64token
 * character set. The token still must be verified by Supabase Auth.
 *
 * @param {string | null} value
 * @returns {ParsedAuthorizationHeader}
 */
export function parseAuthorizationHeader(value) {
  if (value === null) return { kind: "absent" };

  const match = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/i.exec(value);
  if (!match) return { kind: "invalid" };

  return { kind: "bearer", token: match[1] };
}

/**
 * A well-formed bearer header may proceed without a browser Origin because
 * the caller must subsequently validate that token with Supabase Auth. All
 * cookie/fallback requests require an exact configured origin, including
 * requests carrying empty or malformed Authorization headers.
 *
 * @param {{ authorizationHeader: string | null, configuredOrigin: string | undefined, requestOrigin: string | null }} input
 * @returns {boolean}
 */
export function isUploadOriginAccepted({ authorizationHeader, configuredOrigin, requestOrigin }) {
  if (parseAuthorizationHeader(authorizationHeader).kind === "bearer") return true;
  if (!configuredOrigin || !requestOrigin) return false;

  try {
    return new URL(configuredOrigin).origin === requestOrigin;
  } catch {
    return false;
  }
}
