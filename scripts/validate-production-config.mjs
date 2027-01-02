import { pathToFileURL } from 'node:url';

const REQUIRED_FALSE_FLAGS = [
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
];

function validHttpsOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === ''
      && url.pathname === '/' && url.search === '' && url.hash === ''
      && !['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isPlaceholder(value) {
  return /(?:replace[_\s-]?with|placeholder|change[_\s-]?me|example|dummy)/i.test(value.trim());
}

export function validateProductionConfig(env) {
  const errors = [];
  if (env.NODE_ENV !== 'production') errors.push('NODE_ENV must be production.');
  if (!validHttpsOrigin(env.NEXT_PUBLIC_APP_URL ?? '')) errors.push('NEXT_PUBLIC_APP_URL must be an approved public HTTPS origin.');
  if (env.ZEVUNIO_PUBLIC_INDEXING_ENABLED !== undefined && !['true', 'false'].includes(env.ZEVUNIO_PUBLIC_INDEXING_ENABLED)) {
    errors.push('ZEVUNIO_PUBLIC_INDEXING_ENABLED must be true or false when provided.');
  }
  let supabaseUrl;
  try { supabaseUrl = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? ''); } catch { /* reported below */ }
  if (!supabaseUrl || supabaseUrl.protocol !== 'https:' || supabaseUrl.username !== '' || supabaseUrl.password !== '' || supabaseUrl.pathname !== '/' || supabaseUrl.search !== '' || supabaseUrl.hash !== '' || ['localhost','127.0.0.1','::1'].includes(supabaseUrl.hostname.toLowerCase())) {
    errors.push('NEXT_PUBLIC_SUPABASE_URL must be a public HTTPS endpoint.');
  }
  if (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) errors.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required.');
  else if (isPlaceholder(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) errors.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must not be a template placeholder.');
  if (!env.SUPABASE_SECRET_KEY?.trim()) errors.push('SUPABASE_SECRET_KEY is required as a server-only secret.');
  else if (isPlaceholder(env.SUPABASE_SECRET_KEY)) errors.push('SUPABASE_SECRET_KEY must not be a template placeholder.');
  else if (env.SUPABASE_SECRET_KEY === env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) errors.push('SUPABASE_SECRET_KEY must be distinct from the public client key.');
  const appOrigin = (() => { try { return new URL(env.NEXT_PUBLIC_APP_URL).origin; } catch { return ''; } })();
  const redirectOrigins = (env.ZEVUNIO_AUTH_REDIRECT_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (!redirectOrigins.length || redirectOrigins.some((origin) => !validHttpsOrigin(origin)) || !redirectOrigins.includes(appOrigin)) {
    errors.push('ZEVUNIO_AUTH_REDIRECT_ORIGINS must contain only approved HTTPS origins and include the application origin.');
  }
  for (const variable of [
    'ZEVUNIO_PRIVATE_STORAGE_POLICY_ATTESTED',
    'ZEVUNIO_TRUSTED_PROXY_CONFIGURED',
    'ZEVUNIO_AUTH_ABUSE_CONTROLS_ATTESTED',
    'ZEVUNIO_ADMIN_MFA_ENFORCED',
    'ZEVUNIO_DIRECT_ORIGIN_BYPASS_BLOCKED',
    'ZEVUNIO_LOG_REDACTION_CONFIGURED',
    'ZEVUNIO_MONITORING_CONFIGURED',
    'ZEVUNIO_BACKUP_POLICY_APPROVED',
  ]) {
    if (env[variable] !== 'true') errors.push(`${variable} must be explicitly true after operational review.`);
  }
  for (const variable of ['ZEVUNIO_TRUSTED_PROXY_SECRET_REF','ZEVUNIO_RATE_LIMIT_HMAC_KEY_REF','ZEVUNIO_BACKUP_ENCRYPTION_KEY_REF']) {
    if (!/^[A-Za-z0-9._:/-]{3,200}$/.test(env[variable] ?? '')) errors.push(`${variable} must be a non-secret reference to approved secret-management material.`);
  }
  for (const variable of REQUIRED_FALSE_FLAGS) {
    if (env[variable] !== 'false') errors.push(`${variable} must remain false until separately authorized and accepted.`);
  }
  return errors;
}

export function runProductionConfigCheck(env = process.env) {
  const errors = validateProductionConfig(env);
  if (errors.length) {
    process.stderr.write('Production configuration is not ready.\n');
    for (const error of errors) process.stderr.write(`- ${error}\n`);
    process.stderr.write('Secret values were not displayed.\n');
    return 1;
  }
  process.stdout.write('Production configuration preflight passed. No secret values were displayed.\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = runProductionConfigCheck();
