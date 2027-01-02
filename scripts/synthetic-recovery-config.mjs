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

function safeIdentifier(value) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return /^[A-Za-z_][A-Za-z0-9_$]{0,62}$/.test(normalized) ? normalized : undefined;
}

function quotedIdentifierAt(text, index) {
  if (text[index] !== '"') return null;
  let value = "";
  for (let cursor = index + 1; cursor < text.length; cursor += 1) {
    if (text[cursor] !== '"') { value += text[cursor]; continue; }
    if (text[cursor + 1] === '"') { value += '"'; cursor += 1; continue; }
    return { value, end: cursor + 1 };
  }
  return null;
}

function qualifiedIdentifierAfter(text, start) {
  const first = quotedIdentifierAt(text, start);
  if (!first) return undefined;
  if (text[first.end] !== ".") return safeIdentifier(first.value);
  const second = quotedIdentifierAt(text, first.end + 1);
  if (!second) return undefined;
  const schema = safeIdentifier(first.value);
  const table = safeIdentifier(second.value);
  return schema && table ? `${schema}.${table}` : undefined;
}

function quotedTableIdentifier(text, start) {
  const first = quotedIdentifierAt(text, start);
  if (!first) return undefined;
  if (text[first.end] === ".") return qualifiedIdentifierAfter(text, start);
  if (first.value.includes(".")) {
    const parts = first.value.split(".");
    if (parts.length === 2) {
      const schema = safeIdentifier(parts[0]);
      const table = safeIdentifier(parts[1]);
      if (schema && table) return `${schema}.${table}`;
    }
  }
  return safeIdentifier(first.value);
}

function databaseTable(stderr) {
  const text = String(stderr ?? "");
  const schemaField = text.match(/(?:^|\n)\s*SCHEMA NAME:\s*([A-Za-z_][A-Za-z0-9_$]{0,62})\s*\n\s*TABLE NAME:\s*([A-Za-z_][A-Za-z0-9_$]{0,62})/i);
  if (schemaField) return `${schemaField[1]}.${schemaField[2]}`;
  const quotedTableMarkers = [/\bon table\s+/i, /\bprocessing data for table\s+/i];
  for (const marker of quotedTableMarkers) {
    const match = marker.exec(text);
    if (!match) continue;
    const table = quotedTableIdentifier(text, match.index + match[0].length);
    if (table) return table;
  }
  const copy = /(?:Command was:\s*)?\bCOPY\s+(?:"[A-Za-z_][A-Za-z0-9_$]{0,62}"(?:\."[A-Za-z_][A-Za-z0-9_$]{0,62}")?|[A-Za-z_][A-Za-z0-9_$]{0,62}(?:\.[A-Za-z_][A-Za-z0-9_$]{0,62})?)\s+(?:\(|FROM\b)/i.exec(text);
  if (copy) {
    const match = copy[0].match(/\bCOPY\s+((?:"[A-Za-z_][A-Za-z0-9_$]{0,62}"(?:\."[A-Za-z_][A-Za-z0-9_$]{0,62}")?)|(?:[A-Za-z_][A-Za-z0-9_$]{0,62}(?:\.[A-Za-z_][A-Za-z0-9_$]{0,62})?))/i);
    if (match) {
      const raw = match[1].replaceAll('"', "");
      if (/^[A-Za-z_][A-Za-z0-9_$]{0,62}(?:\.[A-Za-z_][A-Za-z0-9_$]{0,62})?$/.test(raw)) return raw;
    }
  }
  return undefined;
}

const CONSTRAINT_SQLSTATES = [
  [/violates not-null constraint/i, "23502"],
  [/violates foreign key constraint/i, "23503"],
  [/violates unique constraint|duplicate key value violates unique constraint/i, "23505"],
  [/violates check constraint/i, "23514"],
  [/violates exclusion constraint/i, "23P01"],
];

function databaseOperation(stderr) {
  const text = String(stderr ?? "");
  const markers = [
    [/\bprocessing data for table\b/i, "data-copy"],
    [/\bCOPY\s+[\"A-Za-z_]/i, "data-copy"],
    [/\bcreating\s+(?:FK\s+)?CONSTRAINT\b/i, "constraint-create"],
    [/\bcreating\s+TABLE\b/i, "table-create"],
    [/\bcreating\s+INDEX\b/i, "index-create"],
  ];
  let selected;
  for (const [pattern, operation] of markers) {
    const match = pattern.exec(text);
    if (match && (!selected || match.index > selected.index)) selected = { index: match.index, operation };
  }
  return selected?.operation;
}

// Parse only PostgreSQL diagnostic identifiers. Never return SQL, row values,
// paths, credentials, URLs, DETAIL, or the raw error string to workflow logs.
export function recoveryDatabaseDiagnostic(stderr) {
  const text = String(stderr ?? "");
  const directState = text.match(/(?:SQLSTATE|SQL state)\s*[:=]?\s*([0-9A-Z]{5})\b/i)
    ?? text.match(/\b(?:ERROR|FATAL|PANIC):\s*([0-9A-Z]{5}):/i);
  const inferredState = CONSTRAINT_SQLSTATES.find(([pattern]) => pattern.test(text))?.[1];
  const constraintMatch = text.match(/\bconstraint\s+"((?:[^"]|"")+?)"/i);
  const verboseConstraint = text.match(/(?:^|\n)\s*CONSTRAINT NAME:\s*([A-Za-z_][A-Za-z0-9_$]{0,62})/i);
  const constraint = constraintMatch ? safeIdentifier(constraintMatch[1].replaceAll('""', '"'))
    : safeIdentifier(verboseConstraint?.[1]);
  const operation = databaseOperation(text);
  return {
    ...(directState ? { sqlstate: directState[1].toUpperCase() } : inferredState ? { sqlstate: inferredState } : {}),
    ...(databaseTable(text) ? { table: databaseTable(text) } : {}),
    ...(constraint ? { constraint } : {}),
    ...(operation ? { operation } : {}),
  };
}
