import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QA_CONTAINER, QA_PROJECT_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

const sourceRoot = resolve(process.cwd());
const [mode, migrationFile] = process.argv.slice(2);
const migrations = {
  "20261228030000_review_decision_notification_upsert.sql": {
    version: "20261228030000", name: "review_decision_notification_upsert", predecessor: "20261228020000",
  },
  "20261228040000_submission_receipt_notification_upsert.sql": {
    version: "20261228040000", name: "submission_receipt_notification_upsert", predecessor: "20261228030000",
  },
  "20261228050000_submission_notification_dedupe_key.sql": {
    version: "20261228050000", name: "submission_notification_dedupe_key", predecessor: "20261228040000",
  },
  "20261228060000_revision_receipt_notification_upsert.sql": {
    version: "20261228060000", name: "revision_receipt_notification_upsert", predecessor: "20261228050000",
  },
  "20261228070000_revision_decision_notification_owner.sql": {
    version: "20261228070000", name: "revision_decision_notification_owner", predecessor: "20261228060000",
  },
  "20261228080000_notification_providers_budget_telegram.sql": {
    version: "20261228080000", name: "notification_providers_budget_telegram", predecessor: "20261228070000",
  },
  "20261228090000_telegram_preference_upsert_guard.sql": {
    version: "20261228090000", name: "telegram_preference_upsert_guard", predecessor: "20261228080000",
  },
};
const migration = migrations[migrationFile];
if ((mode !== "--dry-run" && mode !== "--apply") || !migration) throw new Error("Specify --dry-run or --apply followed by an approved Phase 8.2 migration filename.");
if (!process.env.ZEVUNIO_QA_EXTERNAL_ROOT || QA_PROJECT_ROOT === sourceRoot) {
  throw new Error("This migration helper is limited to the explicitly configured external disposable QA project.");
}
assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, requireServices: true, env: process.env });

const sql = (statement) => execFileSync("docker", ["exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c", statement], {
  encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
}).trim();
const { version: migrationVersion, name: migrationName, predecessor } = migration;
const current = sql("select coalesce(max(version),'') from supabase_migrations.schema_migrations");
const alreadyApplied = sql(`select count(*)::text from supabase_migrations.schema_migrations where version='${migrationVersion}'`) === "1";
if (alreadyApplied) {
  console.log(`Migration ${migrationVersion} is already recorded in the isolated QA ledger.`);
  process.exit(0);
}
if (current !== predecessor) {
  throw new Error(`The isolated QA migration ledger is not at the expected predecessor ${predecessor}. No change was made.`);
}

const migrationSql = readFileSync(resolve(sourceRoot, "supabase", "migrations", migrationFile), "utf8");
if (migrationSql.includes("$zevunio_migration$")) throw new Error("Unexpected migration delimiter collision.");
const ledger = `insert into supabase_migrations.schema_migrations(version,statements,name)\nvalues ('${migrationVersion}',array[$zevunio_migration$${migrationSql}$zevunio_migration$]::text[],'${migrationName}');`;
const input = mode === "--dry-run"
  ? `begin;\n${migrationSql}\nrollback;\n`
  : `begin;\n${migrationSql}\n${ledger}\ncommit;\n`;
const result = spawnSync("docker", ["exec", "-i", QA_CONTAINER, "psql", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-Atq"], {
  input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
});
if (result.error || result.status !== 0) throw new Error(`The isolated migration ${mode} failed. ${result.stderr?.trim() || result.error?.message || "Database returned a nonzero status."}`);

if (mode === "--dry-run") {
  console.log(`Migration ${migrationVersion} parsed and executed inside a rolled-back QA transaction.`);
} else {
  const recorded = sql(`select count(*)::text from supabase_migrations.schema_migrations where version='${migrationVersion}' and name='${migrationName}'`);
  if (recorded !== "1") throw new Error("Migration transaction completed without the expected QA ledger entry.");
  console.log(`Migration ${migrationVersion} applied and recorded in the disposable QA ledger.`);
}
