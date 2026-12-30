#!/usr/bin/env bash
set -euo pipefail

avd_name='zevunio-phase81-android'
system_image='system-images;android-36;google_apis;x86_64'
: "${RUNNER_TEMP:?RUNNER_TEMP is required for isolated AVD files}"
: "${GITHUB_ENV:?GITHUB_ENV is required to propagate Android paths}"
: "${ANDROID_HOME:?ANDROID_HOME is required}"

printf 'Inherited Android path settings before isolation:\n'
printf '  ANDROID_HOME=%s\n' "$ANDROID_HOME"
printf '  ANDROID_AVD_HOME=%s\n' "${ANDROID_AVD_HOME:-<unset>}"
printf '  ANDROID_USER_HOME=%s\n' "${ANDROID_USER_HOME:-<unset>}"
printf '  ANDROID_EMULATOR_HOME=%s\n' "${ANDROID_EMULATOR_HOME:-<unset>}"
printf '  ANDROID_SDK_HOME=%s\n' "${ANDROID_SDK_HOME:-<unset>}"

avdmanager="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
emulator="$ANDROID_HOME/emulator/emulator"
if [[ ! -x "$avdmanager" ]]; then
  echo 'AVD creation failure: the pinned Android Virtual Device Manager is unavailable.' >&2
  exit 1
fi
if [[ ! -x "$emulator" ]]; then
  echo 'AVD registration failure: the Android emulator executable is unavailable.' >&2
  exit 1
fi
printf '\nAVD registration using the inherited Android environment (read-only):\n'
if ! "$avdmanager" list avd; then
  echo 'Diagnostic note: the inherited avdmanager registry was unavailable before path isolation.'
fi
if ! "$emulator" -list-avds; then
  echo 'Diagnostic note: the inherited emulator registry was unavailable before path isolation.'
fi

android_runtime_home="$RUNNER_TEMP/zevunio-android-runtime"
export ANDROID_USER_HOME="$android_runtime_home/user"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$android_runtime_home/avd"
# Keep the legacy SDK-home fallback isolated too. Current command-line tools use
# ANDROID_USER_HOME and ANDROID_AVD_HOME, while older components may still read it.
export ANDROID_SDK_HOME="$android_runtime_home/legacy-sdk-home"
mkdir -p "$ANDROID_USER_HOME" "$ANDROID_AVD_HOME" "$ANDROID_SDK_HOME"
printf 'ANDROID_USER_HOME=%s\nANDROID_EMULATOR_HOME=%s\nANDROID_AVD_HOME=%s\nANDROID_SDK_HOME=%s\n' \
  "$ANDROID_USER_HOME" "$ANDROID_EMULATOR_HOME" "$ANDROID_AVD_HOME" "$ANDROID_SDK_HOME" >> "$GITHUB_ENV"
printf 'Effective isolated Android paths:\n  ANDROID_USER_HOME=%s\n  ANDROID_EMULATOR_HOME=%s\n  ANDROID_AVD_HOME=%s\n  ANDROID_SDK_HOME=%s\n' \
  "$ANDROID_USER_HOME" "$ANDROID_EMULATOR_HOME" "$ANDROID_AVD_HOME" "$ANDROID_SDK_HOME"

printf '\nAVD registration before creation (avdmanager):\n'
if ! "$avdmanager" list avd; then
  echo 'Diagnostic note: avdmanager could not list the initially empty isolated AVD registry.'
fi
printf '\nAVD registration before creation (emulator):\n'
if ! "$emulator" -list-avds; then
  echo 'Diagnostic note: emulator could not list the initially empty isolated AVD registry.'
fi

avd_path="$ANDROID_AVD_HOME/$avd_name.avd"
avd_config="$avd_path/config.ini"
if [[ -e "$avd_path" ]]; then
  echo 'AVD creation failure: the dedicated per-run AVD path already exists; refusing to overwrite it.' >&2
  exit 1
fi

printf '\nCreating AVD with the documented explicit path argument: %s\n' "$avd_path"
if ! printf 'no\n' | "$avdmanager" create avd \
  -n "$avd_name" \
  -k "$system_image" \
  -d pixel_7 \
  -p "$avd_path"; then
  echo 'AVD creation failure: avdmanager did not create the Pixel 7 API 36 AVD.' >&2
  exit 1
fi

if [[ ! -s "$avd_config" ]]; then
  search_roots=("$ANDROID_AVD_HOME" "$ANDROID_USER_HOME/avd" "$HOME/.android/avd")
  discovered_configs="$(find "${search_roots[@]}" -type f -path "*/$avd_name.avd/config.ini" -print 2>/dev/null || true)"
  if [[ -n "$discovered_configs" ]]; then
    printf 'AVD configuration path mismatch: avdmanager generated this AVD outside the explicitly requested path.\n' >&2
    printf 'Expected: %s\nFound:\n' "$avd_config" >&2
    while IFS= read -r discovered_config; do
      [[ -n "$discovered_config" ]] && printf '  %s\n' "$discovered_config" >&2
    done <<< "$discovered_configs"
  else
    echo 'AVD creation failure: avdmanager returned successfully but generated no config.ini for the requested AVD.' >&2
  fi
  exit 1
fi

if ! grep -Fxq "AvdId=$avd_name" "$avd_config" \
  || ! grep -Fxq 'abi.type=x86_64' "$avd_config" \
  || ! grep -Eq '^image\.sysdir\.1=system-images/android-36/google_apis/x86_64/?$' "$avd_config"; then
  echo 'AVD configuration path mismatch: generated config.ini does not describe the requested Pixel 7 API 36 x86_64 image.' >&2
  exit 1
fi

avdmanager_listing="$RUNNER_TEMP/zevunio-avdmanager-list.txt"
if ! "$avdmanager" list avd > "$avdmanager_listing"; then
  echo 'Missing AVD registration: avdmanager list avd failed after creation.' >&2
  exit 1
fi
if ! grep -Fq "Name: $avd_name" "$avdmanager_listing"; then
  echo 'Missing AVD registration: the created AVD is absent from avdmanager list avd.' >&2
  exit 1
fi
if ! grep -Fq "Path: $avd_path" "$avdmanager_listing"; then
  printf 'AVD configuration path mismatch: the AVD registry does not point to %s.\n' "$avd_path" >&2
  exit 1
fi

emulator_listing="$RUNNER_TEMP/zevunio-emulator-list.txt"
if ! "$emulator" -list-avds > "$emulator_listing"; then
  echo 'Missing AVD registration: emulator -list-avds failed after creation.' >&2
  exit 1
fi
if ! grep -Fxq "$avd_name" "$emulator_listing"; then
  echo 'Missing AVD registration: emulator -list-avds does not include the created AVD.' >&2
  exit 1
fi
printf '\nVerified avdmanager registration:\n'
cat "$avdmanager_listing"
printf '\nVerified emulator registration:\n'
cat "$emulator_listing"

# Modify only the config that was just generated and verified above.
python3 - "$avd_config" <<'PY'
from pathlib import Path
import sys

config_path = Path(sys.argv[1])
settings = {
    'hw.cpu.ncore': '2',
    'hw.ramSize': '4096',
    'disk.dataPartition.size': '4G',
    'hw.gpu.enabled': 'yes',
    'hw.gpu.mode': 'swiftshader_indirect',
}
lines = [line for line in config_path.read_text().splitlines() if line.split('=', 1)[0] not in settings]
lines.extend(f'{key}={value}' for key, value in settings.items())
config_path.write_text('\n'.join(lines) + '\n')
PY

printf 'Verified Pixel 7 AVD config and both registrations. Config path: %s\n' "$avd_config"
printf 'Verified AVD name: %s\n' "$avd_name"
