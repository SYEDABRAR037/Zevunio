import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProductionConfig } from './validate-production-config.mjs';

const ready = {
  NODE_ENV: 'production',
  NEXT_PUBLIC_APP_URL: 'https://app.example.test/',
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.example.test',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'synthetic-public-key',
  SUPABASE_SECRET_KEY: 'synthetic-server-secret',
  ZEVUNIO_AUTH_REDIRECT_ORIGINS: 'https://app.example.test',
  ZEVUNIO_PRIVATE_STORAGE_POLICY_ATTESTED: 'true',
  ZEVUNIO_TRUSTED_PROXY_CONFIGURED: 'true',
  ZEVUNIO_AUTH_ABUSE_CONTROLS_ATTESTED: 'true',
  ZEVUNIO_ADMIN_MFA_ENFORCED: 'true',
  ZEVUNIO_DIRECT_ORIGIN_BYPASS_BLOCKED: 'true',
  ZEVUNIO_LOG_REDACTION_CONFIGURED: 'true',
  ZEVUNIO_TRUSTED_PROXY_SECRET_REF: 'secret-manager/proxy/ip-key',
  ZEVUNIO_RATE_LIMIT_HMAC_KEY_REF: 'secret-manager/security/rate-limit-key',
  ZEVUNIO_MONITORING_CONFIGURED: 'true',
  ZEVUNIO_BACKUP_POLICY_APPROVED: 'true',
  ZEVUNIO_BACKUP_ENCRYPTION_KEY_REF: 'secret-manager/backup/key',
  ZEVUNIO_BREVO_ENABLED: 'false',
  ZEVUNIO_EXTERNAL_DELIVERY_APPROVED: 'false',
  ZEVUNIO_BREVO_WEBHOOK_ENABLED: 'false',
  ZEVUNIO_TELEGRAM_LINKING_ENABLED: 'false',
  ZEVUNIO_TELEGRAM_SEND_ENABLED: 'false',
  ZEVUNIO_TELEGRAM_WEBHOOK_ENABLED: 'false',
  ZEVUNIO_WHATSAPP_WEBHOOK_ENABLED: 'false',
  ZEVUNIO_PRODUCTION_MEDIA_INTAKE_ENABLED: 'false',
  ZEVUNIO_MALWARE_SCAN_ENABLED: 'false',
  ZEVUNIO_MEDIA_SECURITY_POLICY_APPROVED: 'false',
  ZEVUNIO_ACCOUNT_ERASURE_EXECUTION_ENABLED: 'false',
  ZEVUNIO_ACCOUNT_ERASURE_POLICY_APPROVED: 'false',
  ZEVUNIO_MAINTENANCE_WORKER_ENABLED: 'false',
  ZEVUNIO_MAINTENANCE_POLICY_APPROVED: 'false',
  ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED: 'false',
  ZEVUNIO_DOCUMENT_RETENTION_POLICY_APPROVED: 'false',
  ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED: 'false',
  ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED: 'false',
  ZEVUNIO_AMBASSADOR_APPLICATIONS_ENABLED: 'false',
  ZEVUNIO_AMBASSADOR_GROWTH_ENABLED: 'false',
  ZEVUNIO_AMBASSADOR_RECOGNITION_ENABLED: 'false',
};

test('accepts HTTPS endpoints, reviewed operational references, and fail-closed features', () => {
  assert.deepEqual(validateProductionConfig(ready), []);
});

test('fails closed for missing configuration without echoing secret values', () => {
  const errors = validateProductionConfig({ ...ready, SUPABASE_SECRET_KEY: '', ZEVUNIO_AUTH_REDIRECT_ORIGINS: '' });
  assert.ok(errors.some((error) => error.includes('SUPABASE_SECRET_KEY')));
  assert.ok(errors.some((error) => error.includes('ZEVUNIO_AUTH_REDIRECT_ORIGINS')));
  assert.ok(errors.every((error) => !error.includes('synthetic-server-secret')));
});

test('rejects public and server key template placeholders without echoing them', () => {
  const publicErrors = validateProductionConfig({
    ...ready,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_replace_with_local_key',
  });
  const secretErrors = validateProductionConfig({
    ...ready,
    SUPABASE_SECRET_KEY: 'sb_secret_replace_with_local_key',
  });
  assert.ok(publicErrors.some((error) => error.includes('template placeholder')));
  assert.ok(secretErrors.some((error) => error.includes('template placeholder')));
  assert.ok(secretErrors.every((error) => !error.includes('replace_with_local_key')));
});

test('rejects localhost, credentialed or non-HTTPS origins', () => {
  assert.ok(validateProductionConfig({ ...ready, NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3000' }).some((error) => error.includes('NEXT_PUBLIC_APP_URL')));
  assert.ok(validateProductionConfig({ ...ready, NEXT_PUBLIC_APP_URL: 'https://user:pass@app.example.test' }).some((error) => error.includes('NEXT_PUBLIC_APP_URL')));
  assert.ok(validateProductionConfig({ ...ready, NEXT_PUBLIC_SUPABASE_URL: 'http://supabase.example.test' }).some((error) => error.includes('NEXT_PUBLIC_SUPABASE_URL')));
});

test('rejects every provider, media, privacy-execution, and ambassador gate when enabled', () => {
  for (const flag of [
    'ZEVUNIO_BREVO_ENABLED',
    'ZEVUNIO_EXTERNAL_DELIVERY_APPROVED',
    'ZEVUNIO_BREVO_WEBHOOK_ENABLED',
    'ZEVUNIO_TELEGRAM_LINKING_ENABLED',
    'ZEVUNIO_TELEGRAM_SEND_ENABLED',
    'ZEVUNIO_TELEGRAM_WEBHOOK_ENABLED',
    'ZEVUNIO_WHATSAPP_WEBHOOK_ENABLED',
    'ZEVUNIO_PRODUCTION_MEDIA_INTAKE_ENABLED',
    'ZEVUNIO_MALWARE_SCAN_ENABLED',
    'ZEVUNIO_MEDIA_SECURITY_POLICY_APPROVED',
    'ZEVUNIO_ACCOUNT_ERASURE_EXECUTION_ENABLED',
    'ZEVUNIO_ACCOUNT_ERASURE_POLICY_APPROVED',
    'ZEVUNIO_MAINTENANCE_WORKER_ENABLED',
    'ZEVUNIO_MAINTENANCE_POLICY_APPROVED',
    'ZEVUNIO_DOCUMENT_RETENTION_WORKER_ENABLED',
    'ZEVUNIO_DOCUMENT_RETENTION_POLICY_APPROVED',
    'ZEVUNIO_PERSONAL_DATA_EXPORT_ENABLED',
    'ZEVUNIO_PERSONAL_DATA_EXPORT_SCOPE_APPROVED',
    'ZEVUNIO_AMBASSADOR_APPLICATIONS_ENABLED',
    'ZEVUNIO_AMBASSADOR_GROWTH_ENABLED',
    'ZEVUNIO_AMBASSADOR_RECOGNITION_ENABLED',
  ]) {
    assert.ok(validateProductionConfig({ ...ready, [flag]: 'true' }).some((error) => error.includes(flag)));
  }
});

test('requires explicit authentication, administrator, proxy-isolation, and logging attestations', () => {
  for (const variable of ['ZEVUNIO_AUTH_ABUSE_CONTROLS_ATTESTED','ZEVUNIO_ADMIN_MFA_ENFORCED','ZEVUNIO_DIRECT_ORIGIN_BYPASS_BLOCKED','ZEVUNIO_LOG_REDACTION_CONFIGURED']) {
    assert.ok(validateProductionConfig({ ...ready, [variable]: 'false' }).some((error) => error.includes(variable)));
  }
});

test('validates the optional public indexing flag without enabling it by default', () => {
  assert.deepEqual(validateProductionConfig({ ...ready, ZEVUNIO_PUBLIC_INDEXING_ENABLED: 'false' }), []);
  assert.deepEqual(validateProductionConfig({ ...ready, ZEVUNIO_PUBLIC_INDEXING_ENABLED: 'true' }), []);
  assert.ok(validateProductionConfig({ ...ready, ZEVUNIO_PUBLIC_INDEXING_ENABLED: 'yes' }).some((error) => error.includes('ZEVUNIO_PUBLIC_INDEXING_ENABLED')));
});
