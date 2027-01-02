import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { QA_CONTAINER, QA_PROFILE, QA_PROFILE_NAME, QA_PROJECT_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

if (QA_PROFILE_NAME !== "phase9e1") throw new Error("The erasure catalog is restricted to the independent Phase 9E.1 QA profile.");
assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, requireServices: true, env: process.env });

// Metadata only. This report deliberately excludes row values, object names,
// emails, account IDs, document paths and provider settings.
const sql = String.raw`
with fk_columns as (
  select n.nspname as table_schema, t.relname as table_name, c.conname as constraint_name,
    rn.nspname as referenced_schema, rt.relname as referenced_table,
    string_agg(a.attname, ',' order by k.ordinality) as columns,
    case c.confdeltype when 'a' then 'NO ACTION' when 'r' then 'RESTRICT' when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' end as delete_action
  from pg_constraint c
  join pg_class t on t.oid=c.conrelid join pg_namespace n on n.oid=t.relnamespace
  join pg_class rt on rt.oid=c.confrelid join pg_namespace rn on rn.oid=rt.relnamespace
  cross join lateral unnest(c.conkey) with ordinality k(attnum,ordinality)
  join pg_attribute a on a.attrelid=t.oid and a.attnum=k.attnum
  where c.contype='f' and n.nspname in ('public','private')
  group by n.nspname,t.relname,c.conname,rn.nspname,rt.relname,c.confdeltype
)
select 'FOREIGN_KEY|'||table_schema||'.'||table_name||'|'||constraint_name||'|'||columns||'|'||referenced_schema||'.'||referenced_table||'|'||delete_action
from fk_columns
where referenced_schema='auth' or columns ~* '(user|actor|reviewer|owner|student|applicant|member|subject|creator|issuer)'
order by table_schema,table_name,constraint_name;
select 'TRIGGER|'||n.nspname||'.'||t.relname||'|'||g.tgname||'|'||pn.nspname||'.'||p.proname||'|'||g.tgenabled::text
from pg_trigger g join pg_class t on t.oid=g.tgrelid join pg_namespace n on n.oid=t.relnamespace
join pg_proc p on p.oid=g.tgfoid join pg_namespace pn on pn.oid=p.pronamespace
where not g.tgisinternal and n.nspname in ('public','private')
  and (t.relname ~* '(user|profile|student|organisation|referral|ledger|ambassador|privacy|notification|opportunity|storage|verification)'
    or p.proname ~* '(user|profile|student|organisation|referral|ledger|ambassador|privacy|notification|opportunity|storage|verification)')
order by n.nspname,t.relname,g.tgname;
select 'STORAGE_BUCKET|'||id||'|'||public::text||'|'||coalesce(file_size_limit::text,'')||'|'||coalesce(array_to_string(allowed_mime_types,','),'')
from storage.buckets order by id;
select 'STORAGE_POLICY|'||policyname||'|'||roles::text||'|'||cmd||'|'||(qual is not null)::text||'|'||(with_check is not null)::text
from pg_policies where schemaname='storage' and tablename='objects' order by policyname;
`;

const output = execFileSync("docker", [
  "exec", "-i", QA_CONTAINER, "psql", "--no-psqlrc", "--set=ON_ERROR_STOP=1", "--no-password",
  "--username=postgres", "--dbname=postgres", "--tuples-only", "--no-align", "--field-separator=|",
], { cwd: QA_PROJECT_ROOT, encoding: "utf8", input: sql, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" } });

const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const counts = Object.fromEntries(["FOREIGN_KEY", "TRIGGER", "STORAGE_BUCKET", "STORAGE_POLICY"].map((kind) => [kind, lines.filter((line) => line.startsWith(kind + "|")).length]));
const report = [
  "Phase 9E.1 synthetic catalog metadata report",
  `Profile: ${QA_PROFILE.name}`,
  `Project: ${QA_PROFILE.projectId}`,
  "Data queried: schema metadata only, no account or Storage object rows",
  `Foreign-key metadata rows: ${counts.FOREIGN_KEY}`,
  `Trigger metadata rows: ${counts.TRIGGER}`,
  `Storage buckets: ${counts.STORAGE_BUCKET}`,
  `Storage object policies: ${counts.STORAGE_POLICY}`,
  "",
  ...lines,
  "",
  "This catalog is evidence for a synthetic QA schema only. It is not a final production disposition policy or legal approval.",
].join("\n");
const outputDirectory = join(QA_PROJECT_ROOT, "..", "privacy-catalog");
mkdirSync(outputDirectory, { recursive: true, mode: 0o700 });
const reportPath = join(outputDirectory, "synthetic-erasure-catalog.txt");
writeFileSync(reportPath, `${report}\n`, { mode: 0o600 });
chmodSync(reportPath, 0o600);
process.stdout.write(`Synthetic catalog metadata captured. Foreign keys ${counts.FOREIGN_KEY}, triggers ${counts.TRIGGER}, buckets ${counts.STORAGE_BUCKET}, Storage policies ${counts.STORAGE_POLICY}. Private report: ${reportPath}\n`);
