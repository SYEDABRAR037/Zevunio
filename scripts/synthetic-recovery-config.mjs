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

// The existing Supabase bootstrap role is used only inside the guarded QA container.
// No cluster role, authentication rule, or password is changed.
export function isSyntheticRestoreDatabase(database) {
  return typeof database === "string" && /^zevunio_restore_[a-f0-9]{32}$/.test(database);
}
export function recoveryDatabaseConnection(database, { maintenance = false } = {}) {
  if (!isSyntheticRestoreDatabase(database) && !(maintenance && database === "postgres")) {
    throw new Error("Synthetic restore database name is invalid.");
  }
  return ["--host=127.0.0.1", "--port=5432", "--username=supabase_admin", "--no-password", "--dbname=" + database];
}
export function classifyRecoveryDatabaseError(stderr) {
  const text = String(stderr ?? "");
  if (/password authentication failed|no password supplied|role .* does not exist|peer authentication failed|no pg_hba.conf entry/i.test(text)) return "DB-AUTHENTICATION_OR_ROLE";
  if (/permission denied|must be superuser|must be owner|not permitted/i.test(text)) return "DB-PERMISSION";
  if (/can only create extension in database|extension .* is not available|could not open extension control file|must be loaded via shared_preload_libraries/i.test(text)) return "DB-EXTENSION";
  if (/already exists|duplicate key/i.test(text)) return "DB-DUPLICATE";
  if (/violates foreign key|violates check constraint|violates not-null constraint/i.test(text)) return "DB-CONSTRAINT";
  if (/does not exist|undefined table|undefined function/i.test(text)) return "DB-MISSING_OBJECT";
  if (/could not connect|connection refused|connection .* closed|server closed the connection/i.test(text)) return "DB-CONNECTION";
  if (/input file|archive|could not read from|unexpected end of file/i.test(text)) return "DB-ARCHIVE";
  return "DB-UNKNOWN";
}
