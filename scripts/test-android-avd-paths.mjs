import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const repositoryRoot = process.cwd();
const helper = join(repositoryRoot, 'scripts/ci/prepare-android-avd.sh');
const workflowPath = join(repositoryRoot, '.github/workflows/zevunio-android-qa.yml');
const sandbox = mkdtempSync(join(tmpdir(), 'zevunio-android-avd-path-test-'));
const sdk = join(sandbox, 'sdk');
const runnerTemp = join(sandbox, 'runner-temp');
const githubEnv = join(sandbox, 'github-env');
const avdmanager = join(sdk, 'cmdline-tools/latest/bin/avdmanager');
const emulator = join(sdk, 'emulator/emulator');
const sdkmanager = join(sdk, 'cmdline-tools/latest/bin/sdkmanager');
const fakeBin = join(sandbox, 'bin');
const avdName = 'zevunio-phase81-android';

function writeExecutable(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode: 0o755 });
  chmodSync(path, 0o755);
}

function runHelper({ home, temp, envFile, wrongPath = false, variant = 'cli' }) {
  mkdirSync(temp, { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(envFile, '');
  return spawnSync('bash', [helper], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: [fakeBin, process.env.PATH ?? ''].join(delimiter),
      HOME: home,
      ANDROID_HOME: sdk,
      ANDROID_SDK_ROOT: join(sandbox, 'wrong-inherited-sdk-root'),
      ANDROID_AVD_HOME: join(sandbox, 'wrong-inherited-avd-home'),
      ANDROID_USER_HOME: join(sandbox, 'wrong-inherited-user-home'),
      ANDROID_EMULATOR_HOME: join(sandbox, 'wrong-inherited-emulator-home'),
      ANDROID_SDK_HOME: join(sandbox, 'wrong-inherited-sdk-home'),
      XDG_CONFIG_HOME: join(sandbox, 'wrong-inherited-xdg-home'),
      RUNNER_TEMP: temp,
      GITHUB_ENV: envFile,
      FAKE_AVD_WRONG_PATH: wrongPath ? 'true' : 'false',
      FAKE_AVD_VARIANT: variant,
    },
  });
}

try {
  const workflowText = readFileSync(workflowPath, 'utf8');
  assert.match(workflowText, /options:\n\s+- emulator-only\n/);
  assert.equal(
    [...workflowText.matchAll(/refs\/heads\/feature\/phase-9d-campus-ambassador/g)].length,
    2,
    'both Android workflow scopes must accept the current Phase 9D branch',
  );
  assert.equal(
    [...workflowText.matchAll(/refs\/heads\/feature\/phase-8-flutter-mobile-app/g)].length,
    2,
    'both Android workflow scopes must preserve the original Phase 8 branch',
  );
  assert.equal([...workflowText.matchAll(/sudo chown "\$runner_user" "\$device"/g)].length, 2,
    'both Android scopes must grant KVM access to only the ephemeral runner user');
  assert.equal([...workflowText.matchAll(/sudo chmod 0600 "\$device"/g)].length, 2,
    'both Android scopes must retain owner-only KVM permissions');
  assert.doesNotMatch(workflowText, /MODE="0666"|chmod\s+0666|setfacl\s+-m\s+o::rw/,
    'hosted KVM access must not be opened to all runner users');
  assert.match(workflowText, /KVM access setup failed: owner-only device permissions did not become readable and writable/);
  assert.match(workflowText, /  emulator-only:\n[\s\S]*?if: inputs\.scope == 'emulator-only'/);
  assert.match(workflowText, /  android:\n\s+if: inputs\.scope != 'emulator-only'/);
  const emulatorJobStart = workflowText.indexOf('  emulator-only:\n');
  const androidJobStart = workflowText.indexOf('  android:\n', emulatorJobStart + 1);
  assert.ok(emulatorJobStart >= 0 && androidJobStart > emulatorJobStart, 'emulator-only scope must be a separate job');
  const emulatorJobSource = workflowText.slice(emulatorJobStart, androidJobStart);
  assert.match(emulatorJobSource, /scripts\/ci\/prepare-android-avd\.sh/);
  assert.match(emulatorJobSource, /android-36;google_apis;x86_64/);
  assert.match(emulatorJobSource, /adb devices/);
  assert.match(emulatorJobSource, /unset XDG_CONFIG_HOME ANDROID_SDK_HOME ANDROID_USER_HOME ANDROID_EMULATOR_HOME ANDROID_SDK_ROOT/);
  const activeCommands = emulatorJobSource.replace(/^\s*echo\b.*$/gmi, '');
  assert.doesNotMatch(activeCommands, /\bflutter\s+(?:pub|get|analyze|test|build|run)\b|\bnpm\s+(?:ci|install|run)\b|playwright|supabase|docker/i,
    'emulator-only scope must not install application or backend dependencies');
  assert.doesNotMatch(emulatorJobSource, /actions\/(?:setup-node|setup-java)|subosito\/flutter-action/i);
  const helperSource = readFileSync(helper, 'utf8');
  assert.match(helperSource, /"\$avdmanager" --verbose create avd/);
  assert.match(helperSource, /unset XDG_CONFIG_HOME ANDROID_SDK_HOME ANDROID_USER_HOME ANDROID_EMULATOR_HOME ANDROID_SDK_ROOT/);

  mkdirSync(runnerTemp, { recursive: true });
  mkdirSync(join(sdk, 'system-images/android-36/google_apis/x86_64'), { recursive: true });
  mkdirSync(join(sdk, 'cmdline-tools/latest'), { recursive: true });
  writeFileSync(join(sdk, 'cmdline-tools/latest/source.properties'), 'Pkg.Path=cmdline-tools;latest\nPkg.Revision=19.0\n');
  writeFileSync(join(sdk, 'system-images/android-36/google_apis/x86_64/source.properties'), 'Pkg.Path=system-images;android-36;google_apis;x86_64\nPkg.Revision=1\n');
  writeExecutable(sdkmanager, '#!/usr/bin/env bash\necho 19.0\n');
  writeExecutable(join(fakeBin, 'java'), `#!/usr/bin/env bash
printf '  java.version = 21.0.2\\n  user.home = %s\\n' "$HOME" >&2
`);
  writeExecutable(avdmanager, `#!/usr/bin/env bash
set -euo pipefail
name='${avdName}'
if [[ "\${1:-}" == '--verbose' ]]; then shift; fi
case "$1" in
  list)
    inherited_avd_home="\${ANDROID_AVD_HOME:-$HOME/.android/avd}"
    if [[ "\${2:-}" == 'device' ]]; then
      printf 'id: pixel_7\\nName: Pixel 7\\n'
    elif [[ "\${2:-}" == 'avd' && -s "$inherited_avd_home/$name.avd/config.ini" ]]; then
      printf 'Available Android Virtual Devices:\\n    Name: %s\\n    Path: %s\\n' "$name" "$inherited_avd_home/$name.avd"
    else
      printf 'Available Android Virtual Devices:\\n'
    fi
    ;;
  create)
    [[ "$2" == 'avd' ]]
    shift 2
    requested_path=''
    requested_name=''
    while (($#)); do
      case "$1" in
        -p) requested_path="$2"; shift 2 ;;
        -n) requested_name="$2"; shift 2 ;;
        -k|-d) shift 2 ;;
        *) echo "unexpected avdmanager argument: $1" >&2; exit 2 ;;
      esac
    done
    [[ "$requested_name" == "$name" ]]
    [[ "$requested_path" == "$ANDROID_AVD_HOME/$name.avd" ]]
    [[ -z "\${XDG_CONFIG_HOME:-}" && -z "\${ANDROID_SDK_HOME:-}" && -z "\${ANDROID_USER_HOME:-}" && -z "\${ANDROID_EMULATOR_HOME:-}" && -z "\${ANDROID_SDK_ROOT:-}" ]]
    target_path="$requested_path"
    if [[ "\${FAKE_AVD_WRONG_PATH:-}" == 'true' ]]; then
      target_path="$HOME/.android/avd/$name.avd"
    fi
    mkdir -p "$target_path"
    case "\${FAKE_AVD_VARIANT:-cli}" in
      cli) printf 'abi.type=x86_64\\nimage.sysdir.1=system-images/android-36/google_apis/x86_64/\\nhw.device.name=pixel_7\\n' ;;
      studio) printf 'AvdId=%s\\nabi.type=x86_64\\nimage.sysdir.1=system-images/android-36/google_apis/x86_64/\\n' "$name" ;;
      spaced) printf 'abi.type = x86_64\\r\\nimage.sysdir.1 = %s/system-images/android-36/google_apis/x86_64\\r\\nhw.device.name = Pixel 7\\r\\n' "$ANDROID_HOME" ;;
      bad-abi) printf 'abi.type=arm64-v8a\\nimage.sysdir.1=system-images/android-36/google_apis/x86_64/\\n' ;;
      bad-image) printf 'abi.type=x86_64\\nimage.sysdir.1=system-images/android-35/google_apis/x86_64/\\n' ;;
      bad-profile) printf 'abi.type=x86_64\\nimage.sysdir.1=system-images/android-36/google_apis/x86_64/\\nhw.device.name=pixel_7_pro\\n' ;;
      bad-id) printf 'AvdId=other\\nabi.type=x86_64\\nimage.sysdir.1=system-images/android-36/google_apis/x86_64/\\n' ;;
      *) exit 2 ;;
    esac > "$target_path/config.ini"
    ;;
  *) exit 2 ;;
esac
`);
  writeExecutable(emulator, `#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == '-version' ]]; then
  printf 'Android emulator version 36.0.0.0\\n'
elif [[ "$1" == '-list-avds' ]]; then
  inherited_avd_home="\${ANDROID_AVD_HOME:-$HOME/.android/avd}"
  [[ -s "$inherited_avd_home/${avdName}.avd/config.ini" ]] && printf '%s\\n' '${avdName}'
  exit 0
else
  exit 2
fi
`);

  const result = runHelper({ home: join(sandbox, 'home'), temp: runnerTemp, envFile: githubEnv });
  assert.equal(result.status, 0, `AVD helper should succeed with deterministic paths.\n${result.stdout}\n${result.stderr}`);
  const expectedAvdHome = join(runnerTemp, 'zevunio-android-avd-home');
  const expectedConfig = join(expectedAvdHome, `${avdName}.avd/config.ini`);
  assert.ok(existsSync(expectedConfig), 'avdmanager-generated config must be present at the explicit path');
  const config = readFileSync(expectedConfig, 'utf8');
  assert.match(config, /^hw\.cpu\.ncore=2$/m);
  assert.match(config, /^hw\.ramSize=4096$/m);
  assert.match(config, /^disk\.dataPartition\.size=4G$/m);
  assert.match(config, /^hw\.gpu\.mode=swiftshader$/m);
  assert.equal(readFileSync(githubEnv, 'utf8').trim(), `ANDROID_AVD_HOME=${expectedAvdHome}`);
  assert.match(result.stdout, /ANDROID_SDK_HOME=<unset>/);
  assert.match(result.stdout, /XDG_CONFIG_HOME=<unset for avdmanager create>/);
  assert.match(result.stdout, /Verified Pixel 7 AVD config and both registrations/);

  for (const [variant, status, message] of [
    ['studio', 0, ''],
    ['spaced', 0, ''],
    ['bad-abi', 1, 'expected abi.type=x86_64'],
    ['bad-image', 1, 'unexpected system image path'],
    ['bad-profile', 1, 'unexpected hardware profile'],
    ['bad-id', 1, 'unexpected AvdId'],
  ]) {
    const variantResult = runHelper({
      home: join(sandbox, variant + '-home'),
      temp: join(sandbox, variant + '-temp'),
      envFile: join(sandbox, variant + '-env'),
      variant,
    });
    assert.equal(variantResult.status, status, variant + ': ' + variantResult.stdout + variantResult.stderr);
    if (message) assert.ok(variantResult.stderr.includes(message), variantResult.stderr);
  }

  const mismatchHome = join(sandbox, 'mismatch-home');
  const mismatchRunnerTemp = join(sandbox, 'mismatch-runner-temp');
  const mismatchEnvFile = join(sandbox, 'mismatch-github-env');
  const mismatch = runHelper({ home: mismatchHome, temp: mismatchRunnerTemp, envFile: mismatchEnvFile, wrongPath: true });
  assert.equal(mismatch.status, 1, `A config generated at the default home path must be rejected.\n${mismatch.stdout}\n${mismatch.stderr}`);
  assert.match(mismatch.stderr, /AVD configuration path mismatch/);
  assert.ok(mismatch.stderr.includes(join(mismatchHome, '.android/avd', `${avdName}.avd/config.ini`)));
  console.log('Android AVD regression passed: XDG/legacy-home isolation, explicit path, generated-config verification, registration and default-path mismatch detection verified.');
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
