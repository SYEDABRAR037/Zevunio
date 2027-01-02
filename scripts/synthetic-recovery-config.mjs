// Only consume identity returned by the full marker/service guard. No production fallback.
export function recoveryApiConfiguration(identity, env) {
  const raw = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  let url;
  try { url = new URL(raw); } catch { throw new Error("Synthetic recovery API configuration is invalid."); }
  if (identity?.projectId !== "ZevunioPhase9E1QA" || String(identity.apiPort) !== "58321"
      || identity.databaseContainer !== "supabase_db_ZevunioPhase9E1QA"
      || url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)
      || url.port !== String(identity.apiPort) || url.username || url.password
      || url.pathname !== "/" || url.search || url.hash
      || !env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")
      || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
    throw new Error("Synthetic recovery API configuration is invalid.");
  }
  return { url: url.origin, secretKey: env.SUPABASE_SECRET_KEY, anonKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
}

export const STORAGE_METADATA_FILE = ".zevunio-storage-metadata.json";
export function validStorageMime(value) {
  return typeof value === "string" && value.length <= 127 && /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(value);
}
