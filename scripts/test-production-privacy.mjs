import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname);
const read = (path) => readFileSync(resolve(root, path), 'utf8');

test('privacy request migration keeps destructive work out of SQL and pins privileged RPCs', () => {
  const migration = read('supabase/migrations/20261231000000_account_privacy_requests.sql');
  assert.match(migration, /alter table private\.account_privacy_requests enable row level security/);
  assert.match(migration, /private\.require_recent_privacy_authentication\(\)/);
  assert.match(migration, /authentication_epoch < floor\(extract\(epoch from statement_timestamp\(\)\) - 900\)/);
  assert.match(migration, /on conflict \(subject_user_id, request_type\)/);
  assert.match(migration, /where id = p_request_id\s+and subject_user_id = subject_id/);
  assert.match(migration, /r\.user_id = \(select auth\.uid\(\)\) and r\.role = 'administrator'/);
  assert.match(migration, /from public, anon, authenticated, service_role/);
  assert.doesNotMatch(migration, /delete\s+from\s+auth\.users/i);
  assert.doesNotMatch(migration, /delete\s+from\s+storage\.objects/i);
  assert.doesNotMatch(migration, /create\s+trigger/i);
  const erasureInventory = read('supabase/migrations/20270102050000_phase_9e1_erasure_quarantine_storage.sql');
  assert.match(erasureInventory, /q\.document_kind='student'/);
  assert.match(erasureInventory, /zevunio-document-quarantine:v1:/);
  assert.match(erasureInventory, /grant execute on function public\.list_account_erasure_storage_objects\(uuid\) to service_role/);
  assert.match(read('supabase/tests/database/phase_9e1_privacy_lifecycle_test.sql'), /includes only the subject student’s still-quarantined evidence/);
});

test('privacy SQL regression suite is rollback-only and included in exact inventories', () => {
  const sqlFiles = readdirSync(resolve(root, 'supabase/tests/database')).filter((file) => file.endsWith('.sql'));
  const migrations = readdirSync(resolve(root, 'supabase/migrations')).filter((file) => file.endsWith('.sql'));
  const total = sqlFiles.reduce((sum, file) => {
    const source = readFileSync(resolve(root, 'supabase/tests/database', file), 'utf8');
    assert.match(source, /^\s*begin\s*;/i, `${file} begins a transaction`);
    assert.match(source, /rollback\s*;\s*$/i, `${file} rolls its fixture back`);
    return sum + Number(source.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0);
  }, 0);
  const privacy = read('supabase/tests/database/account_privacy_requests_test.sql');
  const lifecycle = read('supabase/tests/database/phase_9e1_privacy_lifecycle_test.sql');
  assert.equal(Number(privacy.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1]), 37);
  assert.match(privacy, /stale authentication cannot create a privacy request/);
  assert.match(privacy, /another student cannot cancel the request/);
  assert.match(privacy, /administrator cannot mark a request complete/);
  assert.equal(sqlFiles.length, 15);
  assert.equal(migrations.length, 78);
  assert.equal(Number(lifecycle.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1]), 95);
  assert.equal(total, 866);
  assert.match(read('scripts/qa-isolated-database.mjs'), /files\.length !== 15 \|\| plannedAssertions !== 866/);
  assert.match(read('scripts/qa-isolated-database.mjs'), /aggregatePgTapDiagnostics\(diagnosticRecords, 15, 866\)/);
  assert.match(read('scripts/qa-github-preflight.mjs'), /migrationCount, 78/);
  assert.match(read('scripts/qa-github-preflight.mjs'), /plannedAssertions, 866/);
});


test('erasure tombstone checkpoint and write are ordered, leased and retry-stable', () => {
  const migration = read('supabase/migrations/20270102030000_phase_9e1_erasure_tombstone_order.sql');
  assert.match(migration, /from private\.account_erasure_jobs j[\s\S]*?for update/);
  assert.match(migration, /p_step_code='create_backup_erasure_tombstone' and p_state='completed'/);
  assert.match(migration, /v_step_state<>'running'/);
  assert.match(migration, /p_subject_digest is null/);
  assert.match(migration, /if found then return v_existing_digest=p_subject_digest/);
  const lifecycle = read('supabase/tests/database/phase_9e1_privacy_lifecycle_test.sql');
  assert.match(lifecycle, /cannot persist a tombstone before its checkpoint starts/);
  assert.match(lifecycle, /checkpoint can start before its tombstone is created/);
  assert.match(lifecycle, /checkpoint cannot complete before the tombstone is created/);
  assert.match(lifecycle, /replaying the same tombstone write is idempotent/);
  assert.match(lifecycle, /cannot replace a request tombstone with a different subject digest/);
});

test('enabled ClamAV scanning stores evidence in durable quarantine before private promotion', () => {
  const upload = read('src/features/verification/upload.ts');
  const quarantine = read('src/features/privacy/server/verification-quarantine.ts');
  const migration = read('supabase/migrations/20270102040000_phase_9e1_document_quarantine.sql');
  assert.match(upload, /clamAvConfigFromEnvironment/);
  assert.match(upload, /inspectClamAvHealth/);
  assert.match(upload, /scanWithClamAvInstream/);
  assert.match(upload, /MAX_SCANNER_SIGNATURE_AGE_MS/);
  assert.match(upload, /Document scanning is temporarily unavailable/);
  assert.match(upload, /scanAndPromoteVerificationDocument/);
  assert.match(quarantine, /begin_document_quarantine/);
  assert.match(quarantine, /advance_document_quarantine/);
  assert.match(quarantine, /destinationBucket: input\.targetBucket/);
  assert.match(migration, /zevunio-document-quarantine/);
  assert.match(migration, /claim_document_quarantine_cleanup/);
  assert.match(read('scripts/verification-maintenance.mjs'), /processDocumentQuarantineCleanupJob/);
  assert.match(upload, /verificationUploadsEnabled\(\)/);
});

test('web and native privacy requests use authenticated server/database boundaries', () => {
  const actions = read('src/features/privacy/privacy-actions.ts');
  const web = read('src/app/(protected)/settings/privacy/page.tsx');
  const admin = read('src/app/(protected)/admin/privacy-requests/page.tsx');
  const mobile = read('apps/mobile/lib/features/privacy/privacy_screen.dart');
  assert.match(actions, /requireAuthenticatedUser\("\/settings\/privacy"\)/);
  assert.match(actions, /requireAdministrator\("\/admin\/privacy-requests"\)/);
  assert.match(actions, /create_account_privacy_request/);
  assert.match(web, /my_account_privacy_requests/);
  assert.match(admin, /admin_list_account_privacy_requests/);
  assert.match(mobile, /client\.rpc\(\s*'create_account_privacy_request'/);
  assert.match(mobile, /client\.rpc\(\s*'cancel_account_privacy_request'/);
  assert.match(read('src/app/account-deletion/page.tsx'), /does not yet delete an account/);
});

test('export source reads follow the persistent quota and one-use cleanup is independently authenticated', () => {
  const lifecycle = read('src/features/privacy/server/export-lifecycle.ts');
  const route = read('src/app/api/privacy/export/route.ts');
  const cleanup = read('src/app/api/privacy/export-cleanup/route.ts');
  const qa = read('scripts/qa-isolated.mjs');
  assert.match(lifecycle, /rateLimiter\.allow[\s\S]*?store\.begin[\s\S]*?typeof input\.source === "function" \? await input\.source\(\)/);
  assert.match(route, /source: \(\) => source\.load\(context\.userId\)/);
  assert.match(cleanup, /privacyOperationGate\("personal_data_export"\)/);
  assert.match(cleanup, /timingSafeEqual/);
  assert.match(cleanup, /cleanupExpiredPersonalExports\(\{ limit: 100/);
  assert.match(qa, /ZEVUNIO_PRIVACY_WORKER_TOKEN: syntheticWorkerToken/);
  assert.match(read('tests/e2e/phase9e1-privacy-export.spec.ts'), /unauthorizedCleanup\.status\(\)\)\.toBe\(401\)/);
});


test('erasure checkpoints are sequential, monotonic, and tombstone-gated', () => {
  const guard = read('supabase/migrations/20270102020000_phase_9e1_erasure_checkpoint_guards.sql');
  assert.match(guard, /v_order_number:=array_position\(v_order,p_step_code\)/);
  assert.match(guard, /v_current_state='completed' then return p_state='completed'/);
  assert.match(guard, /step_number<v_order_number and not exists/);
  assert.match(guard, /p_step_code='create_backup_erasure_tombstone' and not exists/);
  assert.match(guard, /not exists\(select 1 from private\.account_erasure_tombstones t where t\.request_id=p_request_id\)/);
});
