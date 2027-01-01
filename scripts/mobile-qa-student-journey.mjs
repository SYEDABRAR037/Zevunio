import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { assertIsolatedQaEnvironment, QA_CONTAINER, QA_PORTS, QA_PROFILE, QA_PROFILE_NAME, QA_PROJECT_ID } from './qa-isolated-env.mjs';

const root = process.cwd();
const qaRoot = resolve(root, '.qa', QA_PROFILE.rootName);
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
const execFileAsync = promisify(execFile);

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

function readVerifiedQaEnvironment() {
  let marker;
  let env;
  try {
    marker = JSON.parse(readFileSync(markerPath, 'utf8'));
    env = { ...process.env, ...parseEnv(readFileSync(envPath, 'utf8')) };
  } catch {
    fail('The independent disposable QA marker or local environment file is unavailable.');
  }
  if (marker.disposable !== true || marker.markerVersion !== QA_PROFILE.markerVersion || (marker.profile ?? 'phase41') !== QA_PROFILE_NAME || marker.projectId !== QA_PROJECT_ID ||
      marker.databaseContainer !== QA_CONTAINER || marker.ports?.api !== QA_PORTS.api ||
      marker.ports?.database !== QA_PORTS.database || marker.ports?.app !== QA_PORTS.app) {
    fail('Independent disposable-project marker did not match the reserved ' + QA_PROJECT_ID + ' services.');
  }
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  return env;
}

function assertDeviceReady(deviceId) {
  if (!deviceId || !existsSync(adbPath)) fail('A ready Android emulator and ADB are required.');
  try {
    const deviceList = execFileSync(adbPath, ['devices'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10_000,
    });
    if (!new RegExp(`^${deviceId}\\s+device(?:\\s|$)`, 'm').test(deviceList)) {
      fail('The requested Android device is not ready in ADB.');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'The requested Android device is not ready in ADB.') throw error;
    fail('ADB device readiness check timed out or failed.');
  }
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

async function runAdb(deviceId, args, { encoding = 'utf8', timeoutMs = 12_000, signal } = {}) {
  if (signal?.aborted) fail('ADB operation cancelled after another journey stage failed.');
  const commandArgs = deviceId ? ['-s', deviceId, ...args] : args;
  const label = args.slice(0, 2).map((part) => String(part).split(/\s+/)[0]).join(' ');
  try {
    const { stdout } = await execFileAsync(adbPath, commandArgs, {
      encoding,
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
      signal,
      windowsHide: true,
    });
    return stdout;
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) {
      fail(`ADB ${label} was cancelled after another journey stage failed.`);
    }
    if (error?.code === 'ETIMEDOUT' || error?.killed) {
      fail(`ADB ${label} timed out after ${timeoutMs} ms.`);
    }
    fail(`ADB ${label} failed with exit ${error?.code ?? 'unknown'}.`);
  }
}

function prepareJourneyFlutterWorkspace(integrationTarget = 'qa_student_journey_test.dart') {
  const androidAbi = process.env.ZEVUNIO_ANDROID_ABI ?? 'arm64-v8a';
  if (!['arm64-v8a', 'x86_64'].includes(androidAbi)) fail('The Android integration ABI is not allowlisted.');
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
        const isolatedBuildOverride = '        ndk {\n            abiFilters += setOf("' + androidAbi + '")\n        }\n';
        if (destinationBytes.toString('utf8').replace(isolatedBuildOverride, '') === sourceBytes.toString('utf8')) continue;
      }
    }
    copyFileSync(sourcePath, destinationPath);
  }
  // Copy only the requested native target into the ignored QA build workspace.
  if (!/^[a-z0-9_]+\.dart$/.test(integrationTarget)) fail('The requested native integration target name is invalid.');
  const journeyTestPath = resolve(root, 'apps/mobile/integration_test', integrationTarget);
  if (!existsSync(journeyTestPath)) fail(`The native integration target ${integrationTarget} is missing.`);
  const journeyDestination = resolve(journeyFlutterRoot, 'integration_test', integrationTarget);
  mkdirSync(dirname(journeyDestination), { recursive: true });
  if (!existsSync(journeyDestination) ||
      !readFileSync(journeyDestination).equals(readFileSync(journeyTestPath))) {
    copyFileSync(journeyTestPath, journeyDestination);
  }

  // Flutter drive has no build-dir flag, so constrain runtime-only native
  // output to the selected ABI in this ignored workspace copy.
  const gradlePath = resolve(journeyFlutterRoot, 'android/app/build.gradle.kts');
  let gradleSource = readFileSync(gradlePath, 'utf8');
  if (!gradleSource.includes('abiFilters')) {
    const versionLine = '        versionName = flutter.versionName';
    if (!gradleSource.includes(versionLine)) fail('Could not locate the isolated Android defaultConfig insertion point.');
    gradleSource = gradleSource.replace(versionLine, versionLine + '\n        ndk {\n            abiFilters += setOf("' + androidAbi + '")\n        }');
    writeFileSync(gradlePath, gradleSource);
  }
}

async function writeSyntheticImage(filePath, label, profile = false) {
  const sharpModule = await import('sharp');
  const sharp = sharpModule.default;
  const background = profile ? '#0C6B5B' : '#F5FAF8';
  const foreground = profile ? '#FFFFFF' : '#05261F';
  const caption = profile ? 'ZEVUNIO QA' : 'SYNTHETIC TEST DOCUMENT';
  const svg = Buffer.from(`<svg width="640" height="420" xmlns="http://www.w3.org/2000/svg"><rect width="640" height="420" rx="24" fill="${background}"/><rect x="28" y="28" width="584" height="364" rx="16" fill="${profile ? '#08453A' : '#FFFFFF'}" stroke="${profile ? '#FFFFFF' : '#0C6B5B'}" stroke-width="4"/><circle cx="120" cy="120" r="44" fill="#21B889"/><path d="M110 120l9 9 20-25" fill="none" stroke="#05261F" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><text x="320" y="230" text-anchor="middle" font-family="Arial,sans-serif" font-size="30" font-weight="700" fill="${foreground}">${caption}</text><text x="320" y="280" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="${foreground}">${label}</text></svg>`);
  await sharp(svg).png().toFile(filePath);
}

function decodeXmlAttribute(value) {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

function parsePickerNodes(xml) {
  return [...xml.matchAll(/<node\b([^>]*?)\/?\s*>/g)].map((match) => {
    const attributes = Object.fromEntries(
      [...match[1].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)]
        .map((attribute) => [attribute[1], decodeXmlAttribute(attribute[2])]),
    );
    const bounds = attributes.bounds?.match(/^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/);
    return {
      text: attributes.text ?? '',
      description: attributes['content-desc'] ?? '',
      className: attributes.class ?? '',
      resourceId: attributes['resource-id'] ?? '',
      packageName: attributes.package ?? '',
      clickable: attributes.clickable === 'true',
      bounds: bounds ? bounds.slice(1).map(Number) : null,
    };
  });
}

function nodeCenter(node) {
  if (!node.bounds) return null;
  const [left, top, right, bottom] = node.bounds;
  if (right <= left || bottom <= top) return null;
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
}

function uniqueNode(nodes, predicate, label) {
  const matching = nodes.filter((node) => predicate(node) && nodeCenter(node));
  const clickable = matching.filter((node) => node.clickable);
  const source = clickable.length > 0 ? clickable : matching;
  const byBounds = new Map(source.map((node) => [node.bounds.join(','), node]));
  if (byBounds.size !== 1) {
    fail(`The Android picker did not expose one unique accessible ${label} target.`);
  }
  return [...byBounds.values()][0];
}

// AOSP CTS uses icon_thumbnail resource IDs on the classic picker and
// Media/Photo accessibility descriptions on the Compose picker. A thumbnail
// need not itself be clickable: its parent handles the pointer event.
function findSingleMediaTile(nodes, fileName) {
  const isPickerNode = (node) =>
    /^(?:com\.google\.android\.photopicker|com\.(?:google\.)?android\.providers\.media(?:\.module)?)$/.test(node.packageName);
  const eligible = nodes.filter((node) => isPickerNode(node) && nodeCenter(node));
  const candidates = [
    eligible.filter((node) => node.text === fileName || node.description === fileName),
    eligible.filter((node) => /:id\/icon_thumbnail$/.test(node.resourceId)),
    eligible.filter((node) => /^(?:Media|Photo)(?:$|[\s,:;])/i.test(node.description)),
  ];
  for (const group of candidates) {
    if (group.length === 0) continue;
    const unique = [...new Map(group.map((node) => [node.bounds.join(','), node])).values()];
    if (unique.length === 1) return unique[0];
    // Accessibility may expose a labelled parent and a nested thumbnail
    // for the same media cell. Only collapse them if one contains all others.
    const contains = (outer, inner) =>
      outer.bounds[0] <= inner.bounds[0] && outer.bounds[1] <= inner.bounds[1] &&
      outer.bounds[2] >= inner.bounds[2] && outer.bounds[3] >= inner.bounds[3];
    const innermost = unique.filter((node) => unique.every((other) => contains(other, node)));
    return innermost.length === 1 ? innermost[0] : null;
  }
  return null;
}

async function currentForeground(deviceId, signal) {
  const activities = await runAdb(deviceId, ['shell', 'dumpsys', 'activity', 'activities'], {
    timeoutMs: 12_000,
    signal,
  });
  const activityLine = activities.split(/\r?\n/).find((line) =>
    /topResumedActivity=|ResumedActivity:|mResumedActivity:/.test(line));
  const component = activityLine?.match(/\bu\d+\s+([^\s}]+)/)?.[1] ?? null;
  const windows = await runAdb(deviceId, ['shell', 'dumpsys', 'window', 'windows'], {
    timeoutMs: 12_000,
    signal,
  });
  const focusLine = windows.split(/\r?\n/).find((line) =>
    /mCurrentFocus=Window|mFocusedApp=/.test(line)) ?? '';
  if (/AppNotRespondingDialog|AnrDialog|Application Not Responding/i.test(focusLine)) {
    fail('Android ANR dialog detected in the current focused window.');
  }
  return { activityLine: activityLine ?? '', component, focusLine };
}

function isPickerComponent(component) {
  if (!component) return false;
  const packageName = component.split('/')[0];
  return new Set([
    'com.google.android.photopicker',
    'com.google.android.providers.media.module',
    'com.android.providers.media',
  ]).has(packageName);
}

function isZevunioComponent(component) {
  return component?.startsWith('com.zevunio.mobile.dev/') ?? false;
}

async function readPickerNodes(deviceId, signal) {
  await runAdb(deviceId, ['shell', 'uiautomator', 'dump', '/sdcard/zevunio-picker-window.xml'], {
    timeoutMs: 15_000,
    signal,
  });
  const xml = await runAdb(deviceId, ['exec-out', 'cat', '/sdcard/zevunio-picker-window.xml'], {
    timeoutMs: 8_000,
    signal,
  });
  if (/System UI.{0,50}(?:isn.t|is not) responding|Process system isn.t responding/i.test(xml)) {
    fail('Android System UI ANR dialog detected in the current picker window.');
  }
  return parsePickerNodes(xml);
}

async function tapAccessibleNode(deviceId, node, signal) {
  const center = nodeCenter(node);
  if (!center) fail('The selected Android accessibility node has no valid on-screen bounds.');
  await runAdb(deviceId, ['shell', 'input', 'tap', String(center.x), String(center.y)], {
    timeoutMs: 8_000,
    signal,
  });
}

// Android Photo Picker exposes system categories, not arbitrary folder names.
// Keep each generated image in a distinct supported category.
const pickerCategories = Object.freeze({
  Camera: 'DCIM/Camera/',
  Screenshots: 'Pictures/Screenshots/',
  Downloads: 'Download/',
});

function pickerFixturePath(albumName, fileName) {
  if (!Object.hasOwn(pickerCategories, albumName) || !/^zevunio-[A-Za-z0-9_-]+\.png$/.test(fileName)) {
    fail('Synthetic picker category or fixture name is not allowlisted.');
  }
  return `/sdcard/${pickerCategories[albumName]}${fileName}`;
}

async function waitForIndexedFixture(deviceId, albumName, fileName, signal) {
  const relativePath = pickerCategories[albumName];
  const where = `_display_name='${fileName}'`;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const escapedWhere = where.replaceAll("'", "\\'");
    const command = `content query --uri content://media/external/images/media --projection _id:_display_name:relative_path --where ${escapedWhere}`;
    const rows = await runAdb(deviceId, ['shell', command], { timeoutMs: 8_000, signal });
    const exactRows = rows.split(/\r?\n/).filter((row) =>
      row.startsWith('Row:') && row.includes(`_display_name=${fileName}`) && row.includes(`relative_path=${relativePath}`));
    if (exactRows.length === 1) return;
    if (exactRows.length > 1) fail('MediaStore returned duplicate rows for one synthetic picker fixture.');
    await sleep(400, signal);
  }
  fail('MediaStore did not index the exact synthetic image in its isolated picker album.');
}

async function makeImageAvailable(deviceId, imagePath, albumName, fileName, signal) {
  const destination = pickerFixturePath(albumName, fileName);
  await runAdb(deviceId, ['shell', 'mkdir', '-p', `/sdcard/${pickerCategories[albumName]}`], { timeoutMs: 8_000, signal });
  await runAdb(deviceId, ['push', imagePath, destination], { timeoutMs: 15_000, signal });
  await runAdb(deviceId, [
    'shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
    '-d', `file://${destination}`,
  ], { timeoutMs: 12_000, signal });
  await waitForIndexedFixture(deviceId, albumName, fileName, signal);
}

// Only use a thumbnail fallback if MediaStore proves that the entire system
// category contains precisely the intended fixture. Never pick an arbitrary
// image, even if a local emulator contains unrelated photos.
async function assertSingleCategoryFixture(deviceId, albumName, fileName, signal) {
  pickerFixturePath(albumName, fileName);
  const rows = await runAdb(deviceId, [
    'shell', 'content', 'query', '--uri', 'content://media/external/images/media',
    '--projection', '_id:_display_name:relative_path:is_download',
  ], { timeoutMs: 12_000, signal });
  const media = rows.split(/\r?\n/).filter((row) => row.startsWith('Row:')).map((row) => {
    const match = row.match(/_display_name=(.*?), relative_path=(.*?), is_download=(\d+|NULL|null)$/i);
    if (!match) fail('Unable to verify MediaStore category membership safely.');
    return { name: match[1], path: match[2], downloaded: match[3] === '1' };
  });
  const members = media.filter((item) => {
    const path = item.path.toLowerCase();
    if (albumName === 'Camera') return path.startsWith('dcim/camera/');
    if (albumName === 'Screenshots') return path.split('/').includes('screenshots');
    return item.downloaded || path.startsWith('download/');
  });
  if (members.length !== 1 || members[0].name !== fileName ||
      members[0].path !== pickerCategories[albumName]) {
    fail(`The ${albumName} picker category does not contain exactly the one expected synthetic image; use a clean QA emulator.`);
  }
}

async function removeSyntheticPickerFixture(deviceId, albumName, fileName) {
  const path = pickerFixturePath(albumName, fileName);
  await runAdb(deviceId, ['shell', 'rm', '-f', path], { timeoutMs: 8_000 });
  await runAdb(deviceId, [
    'shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
    '-d', `file://${path}`,
  ], { timeoutMs: 12_000 });
}

async function capturePickerDiagnostics(deviceId, label) {
  const safeLabel = label.replace(/[^a-z0-9-]/gi, '-').slice(0, 48);
  const screenshotPath = resolve(mobileEvidenceRoot, `picker-${safeLabel}.png`);
  const metadataPath = resolve(mobileEvidenceRoot, `picker-${safeLabel}.json`);
  let foreground = { activityLine: '', component: null, focusLine: '' };
  try {
    foreground = await currentForeground(deviceId);
  } catch {
    foreground = { activityLine: 'unavailable', component: null, focusLine: 'unavailable' };
  }
  try {
    const image = await runAdb(deviceId, ['exec-out', 'screencap', '-p'], {
      encoding: 'buffer',
      timeoutMs: 10_000,
    });
    writeFileSync(screenshotPath, image);
  } catch {
    // The JSON diagnostic below remains useful when the emulator is not responsive enough to capture a frame.
  }
  writeFileSync(metadataPath, JSON.stringify({
    capturedAt: new Date().toISOString(),
    deviceId,
    currentComponent: foreground.component,
    currentWindowFocus: foreground.focusLine,
    stage: safeLabel,
  }, null, 2), { mode: 0o600 });
}

async function waitForPickerForeground(deviceId, signal, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const foreground = await currentForeground(deviceId, signal);
    if (isPickerComponent(foreground.component)) return;
    await sleep(300, signal);
  }
  fail('The current resumed Android activity did not become the native photo picker.');
}

async function selectSyntheticPickerItem(deviceId, albumName, fileName, signal) {
  try {
    await waitForPickerForeground(deviceId, signal);
    await assertSingleCategoryFixture(deviceId, albumName, fileName, signal);
    let nodes = await readPickerNodes(deviceId, signal);
    const albumVisible = () => nodes.some((node) => node.text === albumName || node.description === albumName);
    if (!albumVisible()) {
      const albumsTab = uniqueNode(nodes, (node) => node.text === 'Albums' || node.description === 'Albums', 'Albums tab');
      await tapAccessibleNode(deviceId, albumsTab, signal);
      const albumDeadline = Date.now() + 45_000;
      while (Date.now() < albumDeadline) {
        const foreground = await currentForeground(deviceId, signal);
        if (!isPickerComponent(foreground.component)) fail('The Android photo picker closed before the synthetic album appeared.');
        nodes = await readPickerNodes(deviceId, signal);
        if (albumVisible()) break;
        await sleep(300, signal);
      }
      if (!albumVisible()) {
        const visibleCategories = Object.keys(pickerCategories).filter((label) =>
          nodes.some((node) => node.text === label || node.description === label));
        fail(`The indexed ${albumName} category did not appear in Albums (recognized categories: ${visibleCategories.join(', ') || 'none'}).`);
      }
    }
    const albumNode = uniqueNode(nodes, (node) => node.text === albumName || node.description === albumName, 'synthetic album');
    await tapAccessibleNode(deviceId, albumNode, signal);

    const mediaDeadline = Date.now() + 45_000;
    let imageTarget;
    while (Date.now() < mediaDeadline) {
      const foreground = await currentForeground(deviceId, signal);
      if (!isPickerComponent(foreground.component)) fail('The Android photo picker closed before its synthetic image was selected.');
      nodes = await readPickerNodes(deviceId, signal);
      imageTarget = findSingleMediaTile(nodes, fileName);
      if (imageTarget) break;
      await sleep(300, signal);
    }
    if (!imageTarget) {
      // Emit only allowlisted structural counts; never raw UI labels or XML.
      const counts = {
        nodes: nodes.length,
        thumbnailIds: nodes.filter((node) => /:id\/icon_thumbnail$/.test(node.resourceId)).length,
        mediaDescriptions: nodes.filter((node) => /^(?:Media|Photo)(?:$|[\s,:;])/i.test(node.description)).length,
      };
      fail(`No unique verified media tile in ${albumName}; structural counts: ${JSON.stringify(counts)}.`);
    }
    await assertSingleCategoryFixture(deviceId, albumName, fileName, signal);
    await tapAccessibleNode(deviceId, imageTarget, signal);

    const returnDeadline = Date.now() + 20_000;
    let confirmationTapped = false;
    while (Date.now() < returnDeadline) {
      const foreground = await currentForeground(deviceId, signal);
      if (isZevunioComponent(foreground.component)) return;
      if (!isPickerComponent(foreground.component)) {
        fail('The native picker left the expected application and picker activities.');
      }
      nodes = await readPickerNodes(deviceId, signal);
      if (!confirmationTapped) {
        const actions = nodes.filter((node) =>
          node.clickable && /^(Add(?: \(\d+\))?|Select|Done|Use photo)$/i.test(node.text || node.description) && nodeCenter(node));
        const uniqueActions = new Map(actions.map((node) => [node.bounds.join(','), node]));
        if (uniqueActions.size === 1) {
          confirmationTapped = true;
          await tapAccessibleNode(deviceId, [...uniqueActions.values()][0], signal);
        }
      }
      await sleep(300, signal);
    }
    fail('The native picker did not return to Zevunio after the verified synthetic image selection.');
  } catch (error) {
    await capturePickerDiagnostics(deviceId, 'selection-failed').catch(() => {});
    throw error;
  }
}

function runFlutter(deviceId, definesPath, env, secrets, { target = 'qa_student_journey_test.dart', extraDefines = [] } = {}) {
  const args = [
    'drive', '--driver=integration_test/qa_driver.dart',
    `--target=integration_test/${target}`, '-d', deviceId,
  ];
  if (env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    args.push(
      '--dart-define=ZEVUNIO_ENV=qa',
      `--dart-define=ZEVUNIO_QA_API_PORT=${QA_PORTS.api}`,
      `--dart-define=ZEVUNIO_QA_APP_PORT=${QA_PORTS.app}`,
      `--dart-define=ZEVUNIO_QA_MAILPIT_PORT=${QA_PORTS.mailpit}`,
      `--dart-define=SUPABASE_URL=http://10.0.2.2:${QA_PORTS.api}`,
      `--dart-define=SUPABASE_PUBLISHABLE_KEY=${env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
      `--dart-define=ZEVUNIO_SITE_ORIGIN=http://10.0.2.2:${QA_PORTS.app}`,
    );
  }
  if (definesPath) args.push(`--dart-define-from-file=${definesPath}`);
  args.push(...extraDefines);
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
  const env = readVerifiedQaEnvironment();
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
  assertDeviceReady(deviceId);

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
  const verificationAlbum = 'Camera';
  const profileAlbum = 'Screenshots';
  const verificationFileName = `zevunio-verification-${runId}.png`;
  const profileFileName = `zevunio-profile-${runId}.png`;
  await writeSyntheticImage(verificationImage, 'FICTIONAL / NO PERSONAL DATA');
  await writeSyntheticImage(profileImage, 'SYNTHETIC PROFILE ART', true);
  await makeImageAvailable(deviceId, verificationImage, verificationAlbum, verificationFileName);
  await makeImageAvailable(deviceId, profileImage, profileAlbum, profileFileName);
  const defines = JSON.stringify({
    QA_JOURNEY_EMAIL: journeyEmail,
    QA_JOURNEY_PASSWORD: journeyPassword,
    QA_JOURNEY_NAME: journeyName,
    QA_JOURNEY_VERIFICATION_FILENAME: verificationFileName,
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
      await expect(application.getByText('Example Fictional Institute', { exact: false })).toBeVisible();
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
      // The student-facing page intentionally calls revoked verification
      // "Access restricted", rather than rendering the raw database enum.
      await expect(studentPage.getByRole('heading', {
        name: 'Your verification access is revoked.',
        exact: true,
      })).toBeVisible({ timeout: 30_000 });
      await expect(studentPage.getByText('Access restricted', { exact: true }).first()).toBeVisible();
      await expect(studentPage.getByRole('link', { name: 'Continue to dashboard', exact: true })).toHaveCount(0);
      // Reload before checking the ledger: do not assert stale pre-revocation metrics.
      await referrerPage.goto(`${baseUrl}/referrals`, { waitUntil: 'domcontentloaded' });
      expect(await readMetric(referrerPage, 'Available balance')).toBe(baseline.points + 100);
      expect(await readMetric(referrerPage, 'Successful referrals')).toBe(baseline.successful + 1);
      expect(await referrerPage.getByRole('row').filter({ hasText: 'Reward reversed' }).count()).toBe(baseline.reversed);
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
      await selectSyntheticPickerItem(deviceId, verificationAlbum, verificationFileName, cancellation.signal);
      coordinator.stages.add('verification_photo_selected');
      await waitForStage(coordinator, 'profile_picker_open', { timeoutMs: 8 * 60_000, signal: cancellation.signal });
      await selectSyntheticPickerItem(deviceId, profileAlbum, profileFileName, cancellation.signal);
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
    for (const [album, name] of [[verificationAlbum, verificationFileName], [profileAlbum, profileFileName]]) {
      await removeSyntheticPickerFixture(deviceId, album, name).catch(() => {
        process.stderr.write('Could not remove an exact generated picker fixture from the QA emulator.\n');
      });
    }
  }
}

export async function runPhotoPickerSmoke({ deviceId, repetitions = 3 }) {
  if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 3) {
    fail('Picker smoke repetition count must be between one and three.');
  }
  readVerifiedQaEnvironment();
  assertDeviceReady(deviceId);
  mkdirSync(mobileEvidenceRoot, { recursive: true });
  const runId = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const fixtures = [];
  for (let index = 1; index <= repetitions; index++) {
    const albumName = ['Camera', 'Screenshots', 'Downloads'][index - 1];
    const fileName = `zevunio-picker-${runId}-${index}.png`;
    const imagePath = resolve(evidenceRoot, `${fileName}`);
    await writeSyntheticImage(imagePath, `FICTIONAL / PICKER SMOKE ${index}`);
    await makeImageAvailable(deviceId, imagePath, albumName, fileName);
    fixtures.push({ albumName, fileName });
  }

  prepareJourneyFlutterWorkspace('qa_picker_smoke_test.dart');
  const mobileRun = runFlutter(
    deviceId,
    null,
    null,
    [],
    {
      target: 'qa_picker_smoke_test.dart',
      extraDefines: [`--dart-define=QA_PICKER_EXPECTED_NAMES=${fixtures.map((fixture) => fixture.fileName).join(',')}`],
    },
  );
  const cancellation = new AbortController();
  try {
    const selectionFlow = (async () => {
      for (const fixture of fixtures) {
        await selectSyntheticPickerItem(deviceId, fixture.albumName, fixture.fileName, cancellation.signal);
      }
    })();
    await Promise.all([mobileRun.completion, selectionFlow]);
    process.stdout.write(`PASS: actual Android photo picker selected and previewed ${repetitions} unique synthetic images without uploading them.\n`);
    process.stdout.write(`Synthetic picker evidence directory: ${mobileEvidenceRoot}\n`);
    return { passed: repetitions };
  } catch (error) {
    cancellation.abort();
    mobileRun.stop();
    throw error;
  } finally {
    cancellation.abort();
    mobileRun.stop();
    for (const fixture of fixtures) {
      await removeSyntheticPickerFixture(deviceId, fixture.albumName, fixture.fileName).catch(() => {
        process.stderr.write('Could not remove an exact generated picker fixture from the QA emulator.\n');
      });
    }
  }
}
