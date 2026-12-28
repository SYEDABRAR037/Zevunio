import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { assertIsolatedQaEnvironment, QA_CONTAINER, QA_PORTS, QA_PROJECT_ID } from './qa-isolated-env.mjs';

const root = process.cwd();
const qaRoot = resolve(root, '.qa/phase-4.1-isolated');
const projectRoot = resolve(qaRoot, 'project');
const markerPath = resolve(qaRoot, '.zevunio-disposable.json');
const envPath = resolve(projectRoot, '.env.local');
const credentialsPath = resolve(projectRoot, '.local-test-credentials.json');
const definesPath = resolve(qaRoot, '.mobile-student-journey-defines.json');
const journeyFlutterRoot = resolve(qaRoot, 'mobile-student-journey');
const androidSdkRoot = resolve(process.env.ANDROID_HOME || `${process.env.HOME}/Library/Android/sdk`);
const adbPath = resolve(androidSdkRoot, 'platform-tools/adb');
const evidenceRoot = resolve(qaRoot, 'native-evidence');
const webEvidenceRoot = resolve(evidenceRoot, 'web');
const mobileEvidenceRoot = resolve(evidenceRoot, 'android');
const baseUrl = `http://127.0.0.1:${QA_PORTS.app}`;

function fail(message) {
  throw new Error(message);
}

function parseEnv(source) {
  const result = {};
  for (const line of source.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const split = line.indexOf('=');
    if (split > 0) result[line.slice(0, split)] = line.slice(split + 1).replace(/^"|"$/g, '');
  }
  return result;
}

function sleep(ms, signal) {
  return new Promise((resolveSleep, rejectSleep) => {
    if (signal?.aborted) {
      rejectSleep(new Error('Journey cancelled after a sibling stage failed.'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      rejectSleep(new Error('Journey cancelled after a sibling stage failed.'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolveSleep();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function startCoordinator(token, values) {
  const stages = new Set();
  let lastStage = 'coordinator_started';
  const server = createServer((request, response) => {
    response.setHeader('cache-control', 'no-store');
    if (request.headers['x-zevunio-qa-journey'] !== token) {
      response.writeHead(403).end();
      return;
    }
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (request.method === 'GET' && url.pathname === '/values') {
      const value = values.get(url.searchParams.get('name') ?? '');
      if (!value) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ value }));
      return;
    }
    if (request.method === 'GET' && url.pathname === '/stages') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ complete: stages.has(url.searchParams.get('name') ?? '') }));
      return;
    }
    if (request.method === 'POST' && url.pathname === '/stages') {
      let body = '';
      request.on('data', (chunk) => { body += chunk; if (body.length > 2048) request.destroy(); });
      request.on('end', () => {
        try {
          const name = JSON.parse(body).name;
          if (typeof name !== 'string' || !/^[a-z0-9_]{1,64}$/.test(name)) {
            response.writeHead(400).end();
            return;
          }
          stages.add(name);
          lastStage = name;
          response.writeHead(204).end();
        } catch {
          response.writeHead(400).end();
        }
      });
      return;
    }
    response.writeHead(404).end();
  });
  return new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') return reject(new Error('Journey coordinator did not bind a local port.'));
      resolveListen({
        server,
        url: `http://10.0.2.2:${address.port}`,
        stages,
        values,
        get lastStage() { return lastStage; },
      });
    });
  });
}

async function waitForStage(coordinator, name, { timeoutMs = 5 * 60_000, signal } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (coordinator.stages.has(name)) return;
    await sleep(300, signal);
  }
  fail(`Timed out at student journey stage ${name}.`);
}

async function readMetric(page, label) {
  const labelNode = page.getByText(label, { exact: true });
  const card = labelNode.locator('..');
  const value = await card.locator('p').nth(1).innerText();
  const parsed = Number(value.replaceAll(',', '').trim());
  if (!Number.isInteger(parsed)) fail(`Could not read the synthetic referral metric “${label}”.`);
  return parsed;
}

async function waitForReferralProgress(page, text, { timeoutMs = 120_000, signal } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) fail('Referral polling cancelled after a sibling journey stage failed.');
    await page.goto(`${baseUrl}/referrals?journeyCheck=${Date.now()}`, { waitUntil: 'domcontentloaded' });
    if (await page.getByText(text, { exact: true }).count()) return;
    await sleep(600, signal);
  }
  fail(`Referral progress did not reach “${text}” within the bounded wait.`);
}

async function login(page, email, password) {
  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 30_000 });
}

function runAdb(deviceId, args, options = {}) {
  return execFileSync(adbPath, ['-s', deviceId, ...args], {
    encoding: options.encoding ?? 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 8 * 1024 * 1024,
  });
}

function prepareJourneyFlutterWorkspace() {
  mkdirSync(journeyFlutterRoot, { recursive: true });
  const trackedFiles = execFileSync('git', ['ls-files', '-z', 'apps/mobile'], {
    cwd: root,
    encoding: 'utf8',
  }).split('\0').filter(Boolean);
  if (trackedFiles.length === 0) fail('No tracked Flutter application files were found for the isolated journey workspace.');
  for (const trackedPath of trackedFiles) {
    const relativePath = trackedPath.slice('apps/mobile/'.length);
    if (!relativePath || relativePath.startsWith('../')) fail('Unexpected tracked Flutter path while preparing the isolated workspace.');
    const sourcePath = resolve(root, trackedPath);
    const destinationPath = resolve(journeyFlutterRoot, relativePath);
    mkdirSync(dirname(destinationPath), { recursive: true });
    const sourceBytes = readFileSync(sourcePath);
    if (existsSync(destinationPath)) {
      const destinationBytes = readFileSync(destinationPath);
      if (sourceBytes.equals(destinationBytes)) continue;
      if (relativePath === 'android/app/build.gradle.kts') {
        const arm64BuildOverride = '        ndk {\n            abiFilters += setOf("arm64-v8a")\n        }\n';
        if (destinationBytes.toString('utf8').replace(arm64BuildOverride, '') === sourceBytes.toString('utf8')) continue;
      }
    }
    copyFileSync(sourcePath, destinationPath);
  }
  // This test is new and intentionally remains untracked until reviewed.
  const journeyTestPath = resolve(root, 'apps/mobile/integration_test/qa_student_journey_test.dart');
  if (!existsSync(journeyTestPath)) fail('The dedicated synthetic student journey test is missing.');
  const journeyDestination = resolve(journeyFlutterRoot, 'integration_test/qa_student_journey_test.dart');
  mkdirSync(dirname(journeyDestination), { recursive: true });
  if (!existsSync(journeyDestination) ||
      !readFileSync(journeyDestination).equals(readFileSync(journeyTestPath))) {
    copyFileSync(journeyTestPath, journeyDestination);
  }

  // The disposable emulator is arm64-v8a. Flutter drive does not expose a
  // build-dir flag, so keep the runtime-only build efficient by filtering
  // native output in this ignored workspace copy, never in tracked source.
  const gradlePath = resolve(journeyFlutterRoot, 'android/app/build.gradle.kts');
  let gradleSource = readFileSync(gradlePath, 'utf8');
  if (!gradleSource.includes('abiFilters')) {
    const versionLine = '        versionName = flutter.versionName';
    if (!gradleSource.includes(versionLine)) fail('Could not locate the isolated Android defaultConfig insertion point.');
    gradleSource = gradleSource.replace(versionLine, `${versionLine}\n        ndk {\n            abiFilters += setOf("arm64-v8a")\n        }`);
    writeFileSync(gradlePath, gradleSource);
  }
}

async function writeSyntheticImage(filePath, label, profile = false) {
  const sharpModule = await import('sharp');
  const sharp = sharpModule.default;
  const background = profile ? '#7165E8' : '#F7F8FC';
  const foreground = profile ? '#FFFFFF' : '#111322';
  const caption = profile ? 'ZEVUNIO QA' : 'SYNTHETIC TEST DOCUMENT';
  const svg = Buffer.from(`<svg width="640" height="420" xmlns="http://www.w3.org/2000/svg"><rect width="640" height="420" rx="24" fill="${background}"/><rect x="28" y="28" width="584" height="364" rx="16" fill="${profile ? '#594EC1' : '#FFFFFF'}" stroke="${profile ? '#FFFFFF' : '#7165E8'}" stroke-width="4"/><circle cx="120" cy="120" r="44" fill="#21B889"/><path d="M110 120l9 9 20-25" fill="none" stroke="#111322" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><text x="320" y="230" text-anchor="middle" font-family="Arial,sans-serif" font-size="30" font-weight="700" fill="${foreground}">${caption}</text><text x="320" y="280" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="${foreground}">${label}</text></svg>`);
  await sharp(svg).png().toFile(filePath);
}

async function makeImageAvailable(deviceId, imagePath, basename) {
  const destination = `/sdcard/Pictures/ZevunioSynthetic/${basename}`;
  runAdb(deviceId, ['shell', 'mkdir', '-p', '/sdcard/Pictures/ZevunioSynthetic']);
  runAdb(deviceId, ['push', imagePath, destination]);
  runAdb(deviceId, [
    'shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
    '-d', `file://${destination}`,
  ]);
  await sleep(900);
}

function pickerIsForeground(deviceId) {
  const state = runAdb(deviceId, ['shell', 'dumpsys', 'activity', 'activities']);
  return /com\.google\.android\.providers\.media\.module|com\.android\.providers\.media|PhotoPicker/i.test(state);
}

async function selectSyntheticPickerItem(deviceId, imagePath, fileName, signal) {
  await makeImageAvailable(deviceId, imagePath, fileName);
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && !pickerIsForeground(deviceId)) await sleep(350, signal);
  if (!pickerIsForeground(deviceId)) fail('Native Android photo picker did not become the foreground activity.');

  let selectedBounds = null;
  try {
    runAdb(deviceId, ['shell', 'uiautomator', 'dump', '/sdcard/zevunio-picker-window.xml']);
    const xml = runAdb(deviceId, ['exec-out', 'cat', '/sdcard/zevunio-picker-window.xml']);
    const nodes = [...xml.matchAll(/<node\b([^>]+)>/g)].map((match) => match[1]);
    const candidates = nodes.flatMap((attrs) => {
      const className = attrs.match(/class="([^"]+)"/)?.[1] ?? '';
      const resource = attrs.match(/resource-id="([^"]+)"/)?.[1] ?? '';
      const content = attrs.match(/content-desc="([^"]*)"/)?.[1] ?? '';
      const bounds = attrs.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
      if (!bounds) return [];
      const [, left, top, right, bottom] = bounds.map(Number);
      const width = right - left;
      const height = bottom - top;
      const likelyPhoto = /image|photo|thumbnail|media/i.test(`${className} ${resource} ${content}`);
      if (!likelyPhoto || width < 80 || height < 80 || width > 900 || height > 900) return [];
      return [{ x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2), top }];
    }).sort((first, second) => first.top - second.top);
    selectedBounds = candidates[0] ?? null;
  } catch {
    selectedBounds = null;
  }
  // The synthetic image is inserted immediately before each picker request,
  // so it is the first item in Android's Recent gallery if accessibility nodes
  // do not expose a semantic thumbnail target.
  const target = selectedBounds ?? { x: 170, y: 570 };
  runAdb(deviceId, ['shell', 'input', 'tap', String(target.x), String(target.y)]);
  const returnDeadline = Date.now() + 20_000;
  while (Date.now() < returnDeadline) {
    const activity = runAdb(deviceId, ['shell', 'dumpsys', 'activity', 'activities']);
    if (/com\.zevunio\.mobile\.dev/i.test(activity) && !pickerIsForeground(deviceId)) return;
    await sleep(300, signal);
  }
  fail('The Android photo picker did not return to Zevunio after selecting the synthetic image.');
}

function runFlutter(deviceId, definesPath, env, secrets) {
  const args = [
    'drive', '--driver=integration_test/qa_driver.dart',
    '--target=integration_test/qa_student_journey_test.dart', '-d', deviceId,
    '--dart-define=ZEVUNIO_ENV=qa',
    `--dart-define=SUPABASE_URL=http://10.0.2.2:${QA_PORTS.api}`,
    `--dart-define=SUPABASE_PUBLISHABLE_KEY=${env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
    `--dart-define=ZEVUNIO_SITE_ORIGIN=http://10.0.2.2:${QA_PORTS.app}`,
    `--dart-define-from-file=${definesPath}`,
  ];
  const child = spawn('flutter', args, {
    cwd: journeyFlutterRoot,
    env: {
      ...process.env,
      PUB_CACHE: process.env.PUB_CACHE || resolve(process.env.HOME, '.pub-cache'),
      GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || resolve(process.env.HOME, '.gradle'),
      ANDROID_HOME: androidSdkRoot,
      ANDROID_SDK_ROOT: androidSdkRoot,
      ZEVUNIO_NATIVE_EVIDENCE_DIR: mobileEvidenceRoot,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  const redact = (text) => {
    let value = String(text);
    for (const secret of secrets) if (secret) value = value.split(secret).join('[REDACTED]');
    return value.replace(/\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_JWT]');
  };
  child.stdout.on('data', (chunk) => process.stdout.write(redact(chunk)));
  child.stderr.on('data', (chunk) => process.stderr.write(redact(chunk)));
  let shutdownTimer;
  const timer = setTimeout(() => stop(), 18 * 60_000);
  const completion = new Promise((resolveRun, rejectRun) => {
    child.once('error', rejectRun);
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      clearTimeout(shutdownTimer);
      if (code === 0) resolveRun();
      else rejectRun(new Error(`Flutter student journey exited with ${signal ?? code}.`));
    });
  });

  function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return;
    try {
      if (process.platform !== 'win32') process.kill(-child.pid, 'SIGTERM');
      else child.kill('SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
    shutdownTimer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
          else child.kill('SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }
    }, 5000);
  }

  return { completion, stop };
}

export async function runStudentJourney({ deviceId }) {
  const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
  const env = { ...process.env, ...parseEnv(readFileSync(envPath, 'utf8')) };
  if (marker.disposable !== true || marker.markerVersion !== 1 || marker.projectId !== QA_PROJECT_ID ||
      marker.databaseContainer !== QA_CONTAINER || marker.ports?.api !== QA_PORTS.api ||
      marker.ports?.database !== QA_PORTS.database || marker.ports?.app !== QA_PORTS.app) {
    fail('Independent disposable-project marker did not match the reserved ZevunioPhase41QA services.');
  }
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  // Build only from a disposable source copy under ignored QA state. Flutter
  // has no supported per-drive build-dir flag, and the existing APK in the
  // working tree may be cloud-dataless. This keeps Flutter away from it.
  prepareJourneyFlutterWorkspace();
  const credentialMode = statSync(credentialsPath).mode & 0o777;
  if ((credentialMode & 0o077) !== 0) fail('Synthetic credentials must remain owner-only.');
  const credentials = JSON.parse(readFileSync(credentialsPath, 'utf8'));
  const administrator = credentials.administrator;
  const referrer = credentials.student_verified;
  if (!administrator?.email?.endsWith('@example.invalid') || !administrator?.password ||
      !referrer?.email?.endsWith('@example.invalid') || !referrer?.password) {
    fail('Owner-only synthetic administrator and verified-student credentials are required.');
  }
  if (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')) {
    fail('The isolated project publishable key is unavailable.');
  }
  const appResponse = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(3000), redirect: 'manual' });
  if (appResponse.status !== 200) fail(`Isolated web application did not return HTTP 200 on port ${QA_PORTS.app}.`);
  if (!deviceId || !existsSync(adbPath)) fail('A ready Android emulator and ADB are required.');
  const deviceList = execFileSync(adbPath, ['devices'], { encoding: 'utf8' });
  if (!new RegExp(`^${deviceId}\\s+device(?:\\s|$)`, 'm').test(deviceList)) fail('The requested Android device is not ready in ADB.');

  mkdirSync(webEvidenceRoot, { recursive: true });
  mkdirSync(mobileEvidenceRoot, { recursive: true });
  const runId = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const journeyName = `Synthetic Student Journey ${runId}`;
  const journeyEmail = `phase81-journey-${runId}@example.invalid`;
  const journeyPassword = `Zevunio${randomBytes(20).toString('hex')}9a`;
  const coordinatorToken = randomBytes(32).toString('hex');
  const coordinator = await startCoordinator(coordinatorToken, new Map());
  const verificationImage = resolve(evidenceRoot, `journey-document-${runId}.png`);
  const profileImage = resolve(evidenceRoot, `journey-avatar-${runId}.png`);
  await writeSyntheticImage(verificationImage, 'FICTIONAL / NO PERSONAL DATA');
  await writeSyntheticImage(profileImage, 'SYNTHETIC PROFILE ART', true);
  const defines = JSON.stringify({
    QA_JOURNEY_EMAIL: journeyEmail,
    QA_JOURNEY_PASSWORD: journeyPassword,
    QA_JOURNEY_NAME: journeyName,
    QA_JOURNEY_COORDINATOR_URL: coordinator.url,
    QA_JOURNEY_COORDINATOR_TOKEN: coordinatorToken,
  });
  writeFileSync(definesPath, defines, { mode: 0o600 });
  chmodSync(definesPath, 0o600);

  let browser;
  let mobileRun;
  const cancellation = new AbortController();
  const activeTasks = [];
  const secrets = [administrator.email, administrator.password, referrer.email, referrer.password,
    journeyEmail, journeyPassword, coordinatorToken, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY];
  try {
    const { chromium, expect } = await import('@playwright/test');
    browser = await chromium.launch({ headless: true });
    const adminContext = await browser.newContext();
    const referrerContext = await browser.newContext();
    const studentContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const referrerPage = await referrerContext.newPage();
    const studentPage = await studentContext.newPage();
    let pageErrors = 0;
    for (const page of [adminPage, referrerPage, studentPage]) page.on('pageerror', () => { pageErrors++; });

    await login(referrerPage, referrer.email, referrer.password);
    await referrerPage.goto(`${baseUrl}/referrals`, { waitUntil: 'domcontentloaded' });
    const referralCode = (await referrerPage.getByTestId('referral-code').innerText()).trim();
    if (!/^ZEV-[A-F0-9]{16}$/.test(referralCode)) fail("The referring student's actual website referral code was invalid.");
    const baseline = {
      points: await readMetric(referrerPage, 'Available balance'),
      attributed: await readMetric(referrerPage, 'Attributed registrations'),
      pending: await readMetric(referrerPage, 'Pending referrals'),
      successful: await readMetric(referrerPage, 'Successful referrals'),
      reversed: await referrerPage.getByRole('row').filter({ hasText: 'Reward reversed' }).count(),
    };
    coordinator.values.set('referral_code', referralCode);
    await login(adminPage, administrator.email, administrator.password);

    const adminFlow = (async () => {
      await waitForStage(coordinator, 'student_registered', { timeoutMs: 12 * 60_000, signal: cancellation.signal });
      await waitForReferralProgress(referrerPage, 'Awaiting email confirmation', { signal: cancellation.signal });
      expect(await readMetric(referrerPage, 'Attributed registrations')).toBe(baseline.attributed + 1);
      expect(await readMetric(referrerPage, 'Pending referrals')).toBe(baseline.pending + 1);
      expect(await readMetric(referrerPage, 'Available balance')).toBe(baseline.points);
      expect(await readMetric(referrerPage, 'Successful referrals')).toBe(baseline.successful);
      coordinator.stages.add('registration_attributed');

      await waitForStage(coordinator, 'email_confirmed', { signal: cancellation.signal });
      await waitForReferralProgress(referrerPage, 'Awaiting student verification', { signal: cancellation.signal });
      expect(await readMetric(referrerPage, 'Available balance')).toBe(baseline.points);
      coordinator.stages.add('email_confirmation_observed');

      await waitForStage(coordinator, 'verification_submitted', { signal: cancellation.signal });
      await adminPage.goto(`${baseUrl}/admin/verifications`, { waitUntil: 'domcontentloaded' });
      const application = adminPage.locator('li').filter({ has: adminPage.getByRole('heading', { name: journeyName, exact: true }) }).first();
      await expect(application.getByRole('heading', { name: journeyName, exact: true })).toBeVisible({ timeout: 90_000 });
      await expect(application.getByText('Army Institute of Technology', { exact: false })).toBeVisible();
      await expect(application.getByText('Computer Engineering', { exact: true })).toBeVisible();
      const documentImage = application.locator('img');
      await expect.poll(() => documentImage.evaluate((image) => image.naturalWidth), { timeout: 30_000 }).toBeGreaterThan(0);
      await adminPage.screenshot({
        path: resolve(webEvidenceRoot, 'journey-admin-pending-review.png'),
        fullPage: true,
        style: 'img { visibility: hidden !important; }',
      });
      await application.getByLabel(/I compared the submitted image/).check();
      await application.getByRole('button', { name: 'Approve for one year' }).click();
      await expect(adminPage.getByText('The verification decision was saved.', { exact: true })).toBeVisible();
      await adminPage.screenshot({
        path: resolve(webEvidenceRoot, 'journey-admin-approved.png'),
        fullPage: true,
        style: 'img { visibility: hidden !important; }',
      });
      await waitForReferralProgress(referrerPage, 'Awaiting profile completion', { signal: cancellation.signal });
      expect(await readMetric(referrerPage, 'Available balance')).toBe(baseline.points);
      expect(await readMetric(referrerPage, 'Successful referrals')).toBe(baseline.successful);
      expect(await referrerPage.getByRole('row').filter({ hasText: 'Reward reversed' }).count()).toBe(baseline.reversed);
      coordinator.stages.add('review_approved');

      await waitForStage(coordinator, 'profile_completed', { timeoutMs: 6 * 60_000, signal: cancellation.signal });
      await login(studentPage, journeyEmail, journeyPassword);
      await studentPage.goto(`${baseUrl}/dashboard`, { waitUntil: 'domcontentloaded' });
      await expect(studentPage.getByRole('heading', { name: /Your next opportunity starts here/ })).toBeVisible({ timeout: 45_000 });
      await studentPage.goto(`${baseUrl}/profile`, { waitUntil: 'domcontentloaded' });
      await expect(studentPage.getByRole('heading', { name: 'Profile' })).toBeVisible();
      await expect(studentPage.getByText(journeyName, { exact: true })).toBeVisible();
      await expect(studentPage.getByText('Student opportunity discovery', { exact: true })).toBeVisible();
      await studentPage.screenshot({
        path: resolve(webEvidenceRoot, 'journey-web-profile-synced.png'),
        fullPage: true,
        style: 'img { visibility: hidden !important; }',
      });

      await studentPage.goto(`${baseUrl}/profile/complete`, { waitUntil: 'domcontentloaded' });
      await expect(studentPage.getByRole('heading', { name: 'Complete your profile' })).toBeVisible();
      await studentPage.getByLabel('About Me · Required').fill(
        'Updated on the synthetic Zevunio website during the mobile journey.',
      );
      await studentPage.getByRole('button', { name: 'Continue' }).click();
      await expect(studentPage.getByRole('heading', { name: 'Academics and skills' })).toBeVisible();
      await studentPage.getByRole('button', { name: 'Continue' }).click();
      await expect(studentPage.getByRole('heading', { name: 'Social profiles' })).toBeVisible();
      await studentPage.getByRole('button', { name: 'Continue' }).click();
      await expect(studentPage.getByRole('heading', { name: 'Review your profile' })).toBeVisible();
      await studentPage.getByRole('button', { name: 'Complete profile' }).click();
      await expect(studentPage).toHaveURL(/\/dashboard$/);
      coordinator.stages.add('web_profile_updated');

      await waitForReferralProgress(referrerPage, 'Qualified', { signal: cancellation.signal });
      expect(await readMetric(referrerPage, 'Successful referrals')).toBe(baseline.successful + 1);
      expect(await readMetric(referrerPage, 'Available balance')).toBe(baseline.points + 100);
      expect(await referrerPage.getByRole('row').filter({ hasText: 'Reward reversed' }).count()).toBe(baseline.reversed);
      coordinator.values.set('referrer_email', referrer.email);
      coordinator.values.set('referrer_password', referrer.password);
      coordinator.values.set('expected_referrer_points', String(baseline.points + 100));
      coordinator.values.set('expected_successful_referrals', String(baseline.successful + 1));
      coordinator.values.set('expected_reversed_referrals', String(baseline.reversed));
      const referralRow = referrerPage.getByRole('row').filter({ hasText: 'Qualified' });
      await expect(referralRow.getByText('+100', { exact: false })).toBeVisible();
      await referrerPage.screenshot({
        path: resolve(webEvidenceRoot, 'journey-referral-qualified-z-points.png'),
        fullPage: true,
        style: 'img { visibility: hidden !important; }',
      });
      coordinator.stages.add('referral_qualified');
      await waitForStage(coordinator, 'mobile_confirmed_web_profile', { signal: cancellation.signal });
      await waitForStage(coordinator, 'native_referrer_balance_verified', { signal: cancellation.signal });

      await adminPage.goto(`${baseUrl}/admin/verifications`, { waitUntil: 'domcontentloaded' });
      const approved = adminPage.locator('section[aria-labelledby="approved-heading"]')
        .locator('li').filter({ hasText: journeyName }).first();
      const revoke = approved.getByRole('button', { name: 'Revoke student approval' });
      await expect(revoke).toBeVisible({ timeout: 30_000 });
      adminPage.once('dialog', (dialog) => dialog.accept());
      await revoke.click();
      await expect(adminPage.getByText('The verification decision was saved.', { exact: true })).toBeVisible();
      await studentPage.goto(`${baseUrl}/dashboard`, { waitUntil: 'domcontentloaded' });
      await expect(studentPage).toHaveURL(/\/verification\/status$/);
      await expect(studentPage.getByText('Revoked', { exact: true }).first()).toBeVisible();
      expect(await readMetric(referrerPage, 'Available balance')).toBe(baseline.points + 100);
      expect(await readMetric(referrerPage, 'Successful referrals')).toBe(baseline.successful + 1);
      await studentPage.screenshot({
        path: resolve(webEvidenceRoot, 'journey-web-revoked-access.png'),
        fullPage: true,
        style: 'img { visibility: hidden !important; }',
      });
      coordinator.stages.add('verification_revoked');
      await waitForStage(coordinator, 'native_referral_policy_verified', { signal: cancellation.signal });
      if (pageErrors !== 0) fail(`Observed ${pageErrors} uncaught browser page error(s) during the student journey.`);
    })();

    const pickerFlow = (async () => {
      // The first isolated Android build can take several minutes before the
      // app is installed and opens its native picker. Keep that initial build
      // allowance consistent with the registration-stage bound.
      await waitForStage(coordinator, 'verification_picker_open', { timeoutMs: 15 * 60_000, signal: cancellation.signal });
      await selectSyntheticPickerItem(deviceId, verificationImage, `zevunio-verification-${runId}.png`, cancellation.signal);
      coordinator.stages.add('verification_photo_selected');
      await waitForStage(coordinator, 'profile_picker_open', { timeoutMs: 8 * 60_000, signal: cancellation.signal });
      await selectSyntheticPickerItem(deviceId, profileImage, `zevunio-profile-${runId}.png`, cancellation.signal);
      coordinator.stages.add('profile_photo_selected');
    })();

    mobileRun = runFlutter(deviceId, definesPath, env, secrets);
    const flows = [mobileRun.completion, adminFlow, pickerFlow];
    activeTasks.push(...flows);
    await Promise.all(flows);
    process.stdout.write('PASS: complete Android registration, native image picker/upload, web admin approval/revocation, mobile profile, web/mobile bio sync, and referral qualification journey.\n');
    process.stdout.write(`Synthetic evidence directory: ${evidenceRoot}\n`);
    process.stdout.write('Admin credentials remained host-side and were not written to mobile defines.\n');
    return 0;
  } catch (error) {
    cancellation.abort();
    await browser?.close().catch(() => {});
    mobileRun?.stop();
    if (activeTasks.length) {
      await Promise.race([Promise.allSettled(activeTasks), sleep(8000)]);
    }
    const safeMessage = error instanceof Error ? error.message : 'Unknown student journey failure.';
    process.stderr.write(`Student journey failed or blocked after ${coordinator.lastStage}: ${safeMessage}\n`);
    return 1;
  } finally {
    cancellation.abort();
    mobileRun?.stop();
    coordinator.server.closeAllConnections?.();
    coordinator.server.close();
    if (browser) await browser.close().catch(() => {});
    if (existsSync(definesPath)) unlinkSync(definesPath);
  }
}
