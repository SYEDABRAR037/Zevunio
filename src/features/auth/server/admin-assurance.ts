export type VerifiedAdminClaims = { aal?: unknown };

/** Only the verified JWT returned by getClaims() may satisfy this check. */
export function administratorMfaSatisfied(claims: VerifiedAdminClaims): boolean {
  return claims.aal === "aal2";
}

export function administratorMfaEnforcementEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ZEVUNIO_ADMIN_MFA_ENFORCED === "true";
}
