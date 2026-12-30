import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const repositoryRoot = process.cwd();
const helper = join(repositoryRoot, 'scripts/ci/prepare-android-avd.sh');
const sandbox = mkdtempSync(join(tmpdir(), 'zevunio-android-avd-path-test-'));
const sdk = join(sandbox, 'sdk');
const runnerTemp = join(sandbox, 'runner-temp');
const githubEnv = join(sandbox, 'github-env');
const avdmanager = join(sdk, 'cmdline-tools/latest/bin/avdmanager');
const emulator = join(sdk, 'emulator/emulator');
const avdName = 'zevunio-phase81-android';

function writeExecutable(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode: 0o755 });
  chmodSync(path, 0o755);
}

try {
  mkdirSync(runnerTemp, { recursive: true });
  writeFileSync(githubEnv, '');
  writeExecutable(avdmanager, `#!/usr/bin/env bash
set -euo pipefail
name='${avdName}'
case "$1" in
  list)
    inherited_avd_home="\${ANDROID_AVD_HOME:-$HOME/.android/avd}"
    if [[ "\${2:-}" == 'avd' && -s "$inherited_avd_home/$name.avd/config.ini" ]]; then
      printf 'Available Android Virtual Devices:\\n    Name: %s\\n    Path: %s\\n' "$name" "$inherited_avd_home/$name.avd"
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
    target_path="$requested_path"
    if [[ "\${FAKE_AVD_WRONG_PATH:-}" == 'true' ]]; then
      target_path="$HOME/.android/avd/$name.avd"
    fi
    mkdir -p "$target_path"
    printf 'AvdId=%s\\nabi.type=x86_64\\nimage.sysdir.1=system-images/android-36/google_apis/x86_64/\\n' "$name" > "$target_path/config.ini"
    ;;
  *) exit 2 ;;
esac
`);
  writeExecutable(emulator, `#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == '-list-avds' ]]; then
  inherited_avd_home="\${ANDROID_AVD_HOME:-$HOME/.android/avd}"
  [[ -s "$inherited_avd_home/${avdName}.avd/config.ini" ]] && printf '%s\\n' '${avdName}'
  exit 0
fi
exit 2
`);

  const result = spawnSync('bash', [helper], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      ANDROID_HOME: sdk,
      ANDROID_AVD_HOME: join(sandbox, 'wrong-inherited-avd-home'),
      ANDROID_USER_HOME: join(sandbox, 'wrong-inherited-user-home'),
      ANDROID_EMULATOR_HOME: join(sandbox, 'wrong-inherited-emulator-home'),
      ANDROID_SDK_HOME: join(sandbox, 'wrong-inherited-sdk-home'),
      RUNNER_TEMP: runnerTemp,
      GITHUB_ENV: githubEnv,
    },
  });
  assert.equal(result.status, 0, `AVD helper should succeed with deterministic paths.\n${result.stdout}\n${result.stderr}`);
  const expectedRuntimeRoot = join(runnerTemp, 'zevunio-android-runtime');
  const expectedAvdHome = join(expectedRuntimeRoot, 'avd');
  const expectedConfig = join(expectedAvdHome, `${avdName}.avd/config.ini`);
  assert.ok(existsSync(expectedConfig), 'avdmanager-generated config must be present at the explicit path');
  const config = readFileSync(expectedConfig, 'utf8');
  assert.match(config, /^hw\.cpu\.ncore=2$/m);
  assert.match(config, /^hw\.ramSize=4096$/m);
  assert.match(config, /^disk\.dataPartition\.size=4G$/m);
  assert.match(config, /^hw\.gpu\.mode=swiftshader_indirect$/m);
  const persistedEnvironment = readFileSync(githubEnv, 'utf8');
  assert.ok(persistedEnvironment.includes(`ANDROID_USER_HOME=${join(expectedRuntimeRoot, 'user')}`));
  assert.ok(persistedEnvironment.includes(`ANDROID_EMULATOR_HOME=${join(expectedRuntimeRoot, 'user')}`));
  assert.ok(persistedEnvironment.includes(`ANDROID_AVD_HOME=${expectedAvdHome}`));
  assert.ok(persistedEnvironment.includes(`ANDROID_SDK_HOME=${join(expectedRuntimeRoot, 'legacy-sdk-home')}`));
  assert.match(result.stdout, /Verified Pixel 7 AVD config and both registrations/);

  const mismatchRunnerTemp = join(sandbox, 'mismatch-runner-temp');
  const mismatchHome = join(sandbox, 'mismatch-home');
  const mismatchGithubEnv = join(sandbox, 'mismatch-github-env');
  mkdirSync(mismatchRunnerTemp, { recursive: true });
  mkdirSync(mismatchHome, { recursive: true });
  writeFileSync(mismatchGithubEnv, '');
  const mismatch = spawnSync('bash', [helper], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: mismatchHome,
      ANDROID_HOME: sdk,
      RUNNER_TEMP: mismatchRunnerTemp,
      GITHUB_ENV: mismatchGithubEnv,
      FAKE_AVD_WRONG_PATH: 'true',
    },
  });
  assert.equal(mismatch.status, 1, `A config generated at the default home path must be rejected.\n${mismatch.stdout}\n${mismatch.stderr}`);
  assert.match(mismatch.stderr, /AVD configuration path mismatch/);
  assert.ok(mismatch.stderr.includes(join(mismatchHome, '.android/avd', `${avdName}.avd/config.ini`)));
  console.log('Android AVD path regression passed: explicit path, environment propagation, generated config, registration and default-path mismatch detection verified.');
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
