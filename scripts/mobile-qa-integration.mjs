import { chmodSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { assertIsolatedQaEnvironment, QA_CONTAINER, QA_PORTS, QA_PROJECT_ID } from './qa-isolated-env.mjs';

const root = process.cwd();
process.env.PATH = [dirname(process.execPath), resolve(root, 'node_modules/.bin'), process.env.PATH || ''].join(':');
const qaRoot = resolve(root, '.qa/phase-4.1-isolated');
const projectRoot = resolve(qaRoot, 'project');
const markerPath = resolve(qaRoot, '.zevunio-disposable.json');
const envPath = resolve(projectRoot, '.env.local');
const credentialsPath = resolve(projectRoot, '.local-test-credentials.json');
const generatedCredentialsPath = resolve(root, 'apps/mobile/integration_test/qa_credentials.dart');
const adbPath = resolve(process.env.ANDROID_HOME || `${process.env.HOME}/Library/Android/sdk`, 'platform-tools/adb');

function fail(message) {
  console.error(message);
  process.exit(2);
}

function resetSyntheticOnboardingProfile() {
  const sql = `
do $$
declare fixture_user_id uuid;
begin
  select id into fixture_user_id
    from auth.users
   where email = 'zevunio.local.student-onboarding@example.invalid';
  if fixture_user_id is null then
    raise exception 'Synthetic onboarding fixture is missing';
  end if;
  if exists (
    select 1 from public.student_verifications
     where user_id = fixture_user_id
       and (status <> 'not_submitted' or submitted_at is not null or reviewed_at is not null)
  ) then
    raise exception 'Refusing to reset onboarding fixture with submitted or reviewed verification history';
  end if;
  delete from public.student_verifications where user_id = fixture_user_id;
  delete from public.student_profiles where user_id = fixture_user_id;
end $$;
`;
  execFileSync('docker', [
    'exec', '-i', QA_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-q', '-f', '-',
  ], { input: sql, encoding: 'utf8', stdio: ['pipe', 'ignore', 'pipe'] });
}

function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const split = line.indexOf('=');
    if (split > 0) env[line.slice(0, split)] = line.slice(split + 1).replace(/^"|"$/g, '');
  }
  return env;
}

let marker;
let env;
let credentials;
try {
  marker = JSON.parse(readFileSync(markerPath, 'utf8'));
  env = { ...process.env, ...parseEnv(readFileSync(envPath, 'utf8')) };
  credentials = JSON.parse(readFileSync(credentialsPath, 'utf8'));
} catch {
  fail('The isolated QA marker, environment or synthetic account file is unavailable.');
}
if (marker.disposable !== true || marker.markerVersion !== 1 || marker.projectId !== QA_PROJECT_ID || marker.databaseContainer !== QA_CONTAINER || marker.ports?.api !== QA_PORTS.api || marker.ports?.database !== QA_PORTS.database || marker.ports?.app !== QA_PORTS.app) {
  fail('The independent disposable QA marker did not match the reserved project and ports.');
}
assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
try {
  const response = await fetch(`http://127.0.0.1:${QA_PORTS.app}/`, {
    signal: AbortSignal.timeout(3000),
    redirect: 'manual',
  });
  if (response.status !== 200) fail(`The isolated QA web app did not answer with HTTP 200 on port ${QA_PORTS.app}. Start it with npm --prefix .qa/phase-4.1-isolated/project run start -- --hostname 127.0.0.1 --port ${QA_PORTS.app}.`);
} catch {
  fail(`The isolated QA web app is not available on port ${QA_PORTS.app}. Start it with npm --prefix .qa/phase-4.1-isolated/project run start -- --hostname 127.0.0.1 --port ${QA_PORTS.app}.`);
}
const userFileMode = statSync(credentialsPath).mode & 0o777;
if ((userFileMode & 0o077) !== 0) fail('Synthetic credentials must remain owner-only.');
const student = credentials.student_verified;
const secondStudent = credentials.student_other_verified;
const onboardingStudent = credentials.student_needs_onboarding;
const rejectedStudent = credentials.student_rejected;
if (typeof student?.email !== 'string' || !student.email.endsWith('@example.invalid') || typeof student?.password !== 'string') {
  fail('A synthetic verified-student credential is required.');
}
if (typeof secondStudent?.email !== 'string' || !secondStudent.email.endsWith('@example.invalid') || typeof secondStudent?.password !== 'string') {
  fail('A second synthetic verified-student credential is required for account-switch isolation.');
}
if (typeof onboardingStudent?.email !== 'string' || !onboardingStudent.email.endsWith('@example.invalid') || typeof onboardingStudent?.password !== 'string') {
  fail('A synthetic student-without-academic-profile credential is required for onboarding testing.');
}
if (typeof rejectedStudent?.email !== 'string' || !rejectedStudent.email.endsWith('@example.invalid') || typeof rejectedStudent?.password !== 'string') {
  fail('A synthetic rejected-student credential is required for mobile access-gate testing.');
}
if (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')) {
  fail('The isolated QA environment must provide a publishable client key.');
}

let devices;
try {
  const output = execFileSync(adbPath, ['devices'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  devices = output.split(/\r?\n/).slice(1).filter((line) => /^emulator-\d+\s+device(?:\s|$)/.test(line)).map((line) => line.split(/\s+/)[0]);
} catch {
  fail('ADB is unavailable. Boot an Android emulator before running native QA.');
}
const requestedDeviceId = process.argv.slice(2).find((argument) => !argument.startsWith('--'));
const deviceId = requestedDeviceId || devices[0];
if (!deviceId || !devices.includes(deviceId)) fail('No ready Android emulator was found. Run adb devices and wait for device state.');

const placeholderCredentials = `// Placeholder values only. The guarded integration wrapper inserts ephemeral
// synthetic credentials for a marker-verified run and restores this file.\nconst qaStudentEmail = 'runner-required@example.invalid';\nconst qaStudentPassword = 'not-a-real-qa-password';\nconst qaSecondStudentEmail = 'second-runner-required@example.invalid';\nconst qaSecondStudentPassword = 'not-a-real-second-qa-password';\nconst qaOnboardingEmail = 'onboarding-runner-required@example.invalid';\nconst qaOnboardingPassword = 'not-a-real-onboarding-qa-password';\nconst qaRejectedEmail = 'rejected-runner-required@example.invalid';\nconst qaRejectedPassword = 'not-a-real-rejected-qa-password';\n`;
const dartLiteral = (value) => JSON.stringify(value);
const qaSource = `// Synthetic credentials are generated only for a marker-verified local QA run.\nconst qaStudentEmail = ${dartLiteral(student.email)};\nconst qaStudentPassword = ${dartLiteral(student.password)};\nconst qaSecondStudentEmail = ${dartLiteral(secondStudent.email)};\nconst qaSecondStudentPassword = ${dartLiteral(secondStudent.password)};\nconst qaOnboardingEmail = ${dartLiteral(onboardingStudent.email)};\nconst qaOnboardingPassword = ${dartLiteral(onboardingStudent.password)};\nconst qaRejectedEmail = ${dartLiteral(rejectedStudent.email)};\nconst qaRejectedPassword = ${dartLiteral(rejectedStudent.password)};\n`;
let exitCode = 1;
try {
  writeFileSync(generatedCredentialsPath, qaSource, { mode: 0o600 });
  chmodSync(generatedCredentialsPath, 0o600);
  const availableTargets = ['qa_runtime_test.dart', 'qa_mutations_test.dart', 'qa_submission_report_test.dart', 'qa_access_gate_test.dart', 'qa_auth_registration_test.dart', 'qa_onboarding_test.dart'];
  const requestedTargets = process.argv.find((argument) => argument.startsWith('--only='))?.slice('--only='.length).split(',').filter(Boolean);
  const targets = requestedTargets ?? availableTargets;
  if (targets.length === 0 || targets.some((target) => !availableTargets.includes(target))) {
    fail(`Choose one or more known native scenarios with --only=${availableTargets.join(',')}.`);
  }
  const redact = (value) => {
    let output = String(value ?? '');
    for (const secret of [student.email, student.password, secondStudent.email, secondStudent.password, onboardingStudent.email, onboardingStudent.password, rejectedStudent.email, rejectedStudent.password, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY]) {
      if (secret) output = output.split(secret).join('[REDACTED]');
    }
    return output.replace(/\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_JWT]');
  };
  console.log(`Running ${targets.length} independent native integration scenarios on ${deviceId} against ${QA_PROJECT_ID}.`);
  exitCode = 0;
  for (const target of targets) {
    const args = [
      'drive', '--driver=integration_test/qa_driver.dart', `--target=integration_test/${target}`, '-d', deviceId,
      '--dart-define=ZEVUNIO_ENV=qa',
      `--dart-define=SUPABASE_URL=http://10.0.2.2:${QA_PORTS.api}`,
      `--dart-define=SUPABASE_PUBLISHABLE_KEY=${env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
      `--dart-define=ZEVUNIO_SITE_ORIGIN=http://10.0.2.2:${QA_PORTS.app}`,
    ];
    console.log(`\n[Android QA] ${target}`);
    try {
      if (target === 'qa_onboarding_test.dart') resetSyntheticOnboardingProfile();
      const result = execFileSync('flutter', args, {
        cwd: resolve(root, 'apps/mobile'),
        encoding: 'utf8',
        stdio: ['inherit', 'pipe', 'pipe'],
        env: { ...process.env, ZEVUNIO_NATIVE_EVIDENCE_DIR: resolve(qaRoot, 'native-evidence/android') },
        maxBuffer: 16 * 1024 * 1024,
      });
      if (result.trim()) process.stdout.write(redact(result));
      console.log(`[PASS] ${target}`);
    } catch (error) {
      const output = [error?.stdout, error?.stderr].filter(Boolean).map(redact).join('\n');
      if (output.trim()) process.stderr.write(output);
      console.error(`[FAIL] ${target}`);
      exitCode ||= typeof error?.status === 'number' ? error.status : 1;
    }
  }
} catch (error) {
  const output = [error?.stdout, error?.stderr].filter(Boolean).map((part) => String(part)).join('\n');
  if (output.trim()) process.stderr.write(output);
  exitCode = typeof error?.status === 'number' ? error.status : 1;
} finally {
  writeFileSync(generatedCredentialsPath, placeholderCredentials, { mode: 0o600 });
  chmodSync(generatedCredentialsPath, 0o644);
}
process.exitCode = exitCode;
