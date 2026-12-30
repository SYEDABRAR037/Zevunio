import { chmodSync, existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { assertIsolatedQaEnvironment, QA_CONTAINER, QA_PORTS, QA_PROFILE, QA_PROFILE_NAME, QA_PROJECT_ID } from './qa-isolated-env.mjs';

const root = process.cwd();
process.env.PATH = [dirname(process.execPath), resolve(root, 'node_modules/.bin'), process.env.PATH || ''].join(':');
const qaRoot = resolve(root, '.qa', QA_PROFILE.rootName);
const projectRoot = resolve(qaRoot, 'project');
const markerPath = resolve(qaRoot, '.zevunio-disposable.json');
const envPath = resolve(projectRoot, '.env.local');
const credentialsPath = resolve(projectRoot, '.local-test-credentials.json');
const mobileDefinesPath = resolve(qaRoot, '.mobile-integration-defines.json');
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
if (marker.disposable !== true || marker.markerVersion !== QA_PROFILE.markerVersion || (marker.profile ?? 'phase41') !== QA_PROFILE_NAME || marker.projectId !== QA_PROJECT_ID || marker.databaseContainer !== QA_CONTAINER || marker.ports?.api !== QA_PORTS.api || marker.ports?.database !== QA_PORTS.database || marker.ports?.app !== QA_PORTS.app) {
  fail('The independent disposable QA marker did not match the reserved project and ports.');
}
assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
// A prior interrupted run may have left this ignored test-only define file.
// Remove only this exact file after the disposable QA marker is verified.
if (existsSync(mobileDefinesPath)) unlinkSync(mobileDefinesPath);
try {
  const response = await fetch(`http://127.0.0.1:${QA_PORTS.app}/`, {
    signal: AbortSignal.timeout(3000),
    redirect: 'manual',
  });
  if (response.status !== 200) fail(`The isolated QA web app did not answer with HTTP 200 on port ${QA_PORTS.app}. Start it with npm --prefix .qa/${QA_PROFILE.rootName}/project run start -- --hostname 127.0.0.1 --port ${QA_PORTS.app}.`);
} catch {
  fail(`The isolated QA web app is not available on port ${QA_PORTS.app}. Start it with npm --prefix .qa/${QA_PROFILE.rootName}/project run start -- --hostname 127.0.0.1 --port ${QA_PORTS.app}.`);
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

const journeyTarget = 'qa_student_journey_test.dart';
const availableTargets = ['qa_runtime_test.dart', 'qa_mutations_test.dart', 'qa_submission_report_test.dart', 'qa_access_gate_test.dart', 'qa_auth_registration_test.dart', 'qa_onboarding_test.dart', journeyTarget];
const requestedTargets = process.argv.find((argument) => argument.startsWith('--only='))?.slice('--only='.length).split(',').filter(Boolean);
const targets = requestedTargets ?? availableTargets;
let exitCode = 1;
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
if (process.argv.includes('--install-only')) {
  if (process.argv.some((argument) => argument.startsWith('--only='))) fail('Use --install-only without a native scenario selector.');
  const dartDefines = [
    '--dart-define=ZEVUNIO_ENV=qa',
    `--dart-define=ZEVUNIO_QA_API_PORT=${QA_PORTS.api}`,
    `--dart-define=ZEVUNIO_QA_APP_PORT=${QA_PORTS.app}`,
    `--dart-define=ZEVUNIO_QA_MAILPIT_PORT=${QA_PORTS.mailpit}`,
    `--dart-define=SUPABASE_URL=http://10.0.2.2:${QA_PORTS.api}`,
    `--dart-define=SUPABASE_PUBLISHABLE_KEY=${env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
    `--dart-define=ZEVUNIO_SITE_ORIGIN=http://10.0.2.2:${QA_PORTS.app}`,
  ];
  const flutterCwd = resolve(root, 'apps/mobile');
  console.log(`Building the QA Android application for installation on ${deviceId}.`);
  try {
    const buildOutput = execFileSync('flutter', ['build', 'apk', '--debug', '--no-pub', ...dartDefines], {
      cwd: flutterCwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 16 * 1024 * 1024,
    });
    if (buildOutput.trim()) process.stdout.write(redact(buildOutput));
  } catch (error) {
    const output = [error?.stdout, error?.stderr].filter(Boolean).map(redact).join('\n');
    if (output.trim()) process.stderr.write(output);
    fail('Android application build failure: Flutter could not produce the QA debug APK.');
  }
  const apkPath = resolve(flutterCwd, 'build/app/outputs/flutter-apk/app-debug.apk');
  if (!existsSync(apkPath)) fail('Android application build failure: Flutter exited without the expected debug APK.');
  try {
    const installOutput = execFileSync(adbPath, ['-s', deviceId, 'install', '-r', apkPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 4 * 1024 * 1024,
    });
    if (installOutput.trim()) process.stdout.write(redact(installOutput));
  } catch (error) {
    const output = [error?.stdout, error?.stderr].filter(Boolean).map(redact).join('\n');
    if (output.trim()) process.stderr.write(output);
    fail('Android application installation failure: adb could not install the QA debug APK.');
  }
  console.log('QA Android application build and installation passed.');
  process.exit(0);
}
if (targets.includes(journeyTarget)) {
  if (targets.length !== 1) fail(`${journeyTarget} must run alone through its host-side web/native coordinator.`);
  try {
    const { runStudentJourney } = await import('./mobile-qa-student-journey.mjs');
    exitCode = await runStudentJourney({ deviceId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The integrated student journey failed.';
    console.error(`Student journey could not start: ${message}`);
    exitCode = 1;
  }
  process.exitCode = exitCode;
  process.exit(exitCode);
}
const mobileDefines = JSON.stringify({
  QA_STUDENT_EMAIL: student.email,
  QA_STUDENT_PASSWORD: student.password,
  QA_SECOND_STUDENT_EMAIL: secondStudent.email,
  QA_SECOND_STUDENT_PASSWORD: secondStudent.password,
  QA_ONBOARDING_EMAIL: onboardingStudent.email,
  QA_ONBOARDING_PASSWORD: onboardingStudent.password,
  QA_REJECTED_EMAIL: rejectedStudent.email,
  QA_REJECTED_PASSWORD: rejectedStudent.password,
});
try {
  writeFileSync(mobileDefinesPath, mobileDefines, { mode: 0o600 });
  chmodSync(mobileDefinesPath, 0o600);
  console.log(`Running ${targets.length} independent native integration scenarios on ${deviceId} against ${QA_PROJECT_ID}.`);
  exitCode = 0;
  for (const target of targets) {
    const args = [
      'drive', '--driver=integration_test/qa_driver.dart', `--target=integration_test/${target}`, '-d', deviceId,
      '--dart-define=ZEVUNIO_ENV=qa',
      `--dart-define=ZEVUNIO_QA_API_PORT=${QA_PORTS.api}`,
      `--dart-define=ZEVUNIO_QA_APP_PORT=${QA_PORTS.app}`,
      `--dart-define=ZEVUNIO_QA_MAILPIT_PORT=${QA_PORTS.mailpit}`,
      `--dart-define=SUPABASE_URL=http://10.0.2.2:${QA_PORTS.api}`,
      `--dart-define=SUPABASE_PUBLISHABLE_KEY=${env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
      `--dart-define=ZEVUNIO_SITE_ORIGIN=http://10.0.2.2:${QA_PORTS.app}`,
      `--dart-define-from-file=${mobileDefinesPath}`,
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
  if (existsSync(mobileDefinesPath)) unlinkSync(mobileDefinesPath);
}
process.exitCode = exitCode;
