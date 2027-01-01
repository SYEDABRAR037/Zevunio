export function buildReportOnlyCspCandidate(appOrigin, supabaseOrigin) {
  const app = new URL(appOrigin);
  const supabase = new URL(supabaseOrigin);
  if (!["https:", "http:"].includes(app.protocol) || !["https:", "http:"].includes(supabase.protocol)
      || app.username || app.password || supabase.username || supabase.password) {
    throw new Error("CSP candidate requires credential-free HTTP(S) origins.");
  }
  const websocket = supabase.origin.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase.origin}`,
    `connect-src 'self' ${supabase.origin} ${websocket}`,
    "font-src 'self' data:",
  ].join("; ");
}
