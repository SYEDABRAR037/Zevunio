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
});

test('privacy SQL regression suite is rollback-only and included in exact inventories', () => {
  const sqlFiles = readdirSync(resolve(root, 'supabase/tests/database')).filter((file) => file.endsWith('.sql'));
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
  assert.equal(Number(lifecycle.match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1]), 50);
  assert.equal(total, 821);
  assert.match(read('scripts/qa-isolated-database.mjs'), /files\.length !== 15 \|\| plannedAssertions !== 821/);
  assert.match(read('scripts/qa-isolated-database.mjs'), /aggregatePgTapDiagnostics\(diagnosticRecords, 15, 821\)/);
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
