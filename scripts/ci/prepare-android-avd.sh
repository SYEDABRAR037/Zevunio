#!/usr/bin/env bash
set -euo pipefail

avd_name='zevunio-phase81-android'
system_image='system-images;android-36;google_apis;x86_64'
: "${RUNNER_TEMP:?RUNNER_TEMP is required for isolated AVD files}"
: "${GITHUB_ENV:?GITHUB_ENV is required to propagate Android paths}"
: "${ANDROID_HOME:?ANDROID_HOME is required}"

avdmanager="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
sdkmanager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
emulator="$ANDROID_HOME/emulator/emulator"
if [[ ! -x "$avdmanager" ]]; then
  echo 'AVD creation failure: the Android Virtual Device Manager is unavailable.' >&2
  exit 1
fi
if [[ ! -x "$sdkmanager" ]]; then
  echo 'Android SDK tooling failure: sdkmanager is unavailable.' >&2
  exit 1
fi
if [[ ! -x "$emulator" ]]; then
  echo 'Emulator tooling failure: the Android emulator executable is unavailable.' >&2
  exit 1
fi

print_env() {
  name="$1"
  value="${!name:-<unset>}"
  printf '  %s=%s\n' "$name" "$value"
}
printf 'Inherited Android and XDG path settings before isolation:\n'
printf '  HOME=%s\n' "$HOME"
for name in ANDROID_HOME ANDROID_SDK_ROOT ANDROID_AVD_HOME ANDROID_USER_HOME ANDROID_EMULATOR_HOME ANDROID_SDK_HOME XDG_CONFIG_HOME; do
  print_env "$name"
done
java_properties="$(java -XshowSettings:properties -version 2>&1)"
printf '%s\n' "$java_properties" | awk '/java.version =|user.home =/ {print "  " $0}'
printf 'Android command-line tools version: %s\n' "$("$sdkmanager" --version)"
printf 'Android emulator version:\n'
"$emulator" -version
cmdline_properties="$ANDROID_HOME/cmdline-tools/latest/source.properties"
if [[ -r "$cmdline_properties" ]]; then
  grep -E '^(Pkg.Path|Pkg.Revision)=' "$cmdline_properties" || true
else
  echo 'Android command-line tools source.properties is unavailable.' >&2
  exit 1
fi

image_dir="$ANDROID_HOME/system-images/android-36/google_apis/x86_64"
image_properties="$image_dir/source.properties"
if [[ ! -d "$image_dir" || ! -r "$image_properties" || ! -x "$image_dir" ]]; then
  echo 'Android system image is missing or unreadable at the expected SDK path.' >&2
  exit 1
fi
printf 'Installed Android system image revision:\n'
grep -E '^(Pkg.Path|Pkg.Revision)=' "$image_properties" || true
printf 'Runner temporary directory ownership and permissions:\n'
python3 - "$RUNNER_TEMP" "$ANDROID_HOME" "$image_dir" <<'PY'
import grp
from pathlib import Path
import pwd
import stat
import sys

for raw_path in sys.argv[1:]:
    path = Path(raw_path)
    info = path.stat()
    owner = pwd.getpwuid(info.st_uid).pw_name
    group = grp.getgrgid(info.st_gid).gr_name
    print(f'{owner}:{group} {stat.S_IMODE(info.st_mode):04o} {path}')
PY
if [[ ! -w "$RUNNER_TEMP" || ! -r "$image_dir" ]]; then
  echo 'AVD creation failure: runner temp ownership or SDK image permissions are insufficient.' >&2
  exit 1
fi

printf 'Available Android device profiles matching Pixel 7:\n'
device_listing="$RUNNER_TEMP/zevunio-android-device-profiles.txt"
if ! "$avdmanager" list device > "$device_listing"; then
  echo 'AVD creation failure: avdmanager could not enumerate Android hardware profiles.' >&2
  exit 1
fi
if ! grep -E -i -C 1 'pixel.?7|pixel_7' "$device_listing"; then
  echo 'AVD creation failure: the SDK does not list a Pixel 7 hardware profile.' >&2
  exit 1
fi

# Ubuntu 24.04 can route avdmanager through XDG_CONFIG_HOME while the emulator
# uses a different AVD directory. Remove XDG and deprecated/overlapping home
# overrides for creation, then retain only the documented AVD-home override.
unset XDG_CONFIG_HOME ANDROID_SDK_HOME ANDROID_USER_HOME ANDROID_EMULATOR_HOME ANDROID_SDK_ROOT
android_avd_home="$RUNNER_TEMP/zevunio-android-avd-home"
export ANDROID_AVD_HOME="$android_avd_home"
mkdir -p "$ANDROID_AVD_HOME"
printf 'ANDROID_AVD_HOME=%s\n' "$ANDROID_AVD_HOME" >> "$GITHUB_ENV"
printf 'Effective AVD settings for create and later emulator steps:\n'
printf '  ANDROID_HOME=%s\n  ANDROID_AVD_HOME=%s\n' "$ANDROID_HOME" "$ANDROID_AVD_HOME"
printf '  ANDROID_USER_HOME=<unset, default $HOME/.android>\n  ANDROID_EMULATOR_HOME=<unset, default ANDROID_USER_HOME>\n'
printf '  ANDROID_SDK_HOME=<unset>\n  XDG_CONFIG_HOME=<unset for avdmanager create>\n'

printf '\nAVD registration before creation (avdmanager):\n'
if ! "$avdmanager" list avd; then
  echo 'Diagnostic note: the initially empty isolated avdmanager registry could not be listed.'
fi
printf '\nAVD registration before creation (emulator):\n'
if ! "$emulator" -list-avds; then
  echo 'Diagnostic note: the initially empty isolated emulator registry could not be listed.'
fi

avd_path="$ANDROID_AVD_HOME/$avd_name.avd"
avd_config="$avd_path/config.ini"
if [[ -e "$avd_path" ]]; then
  echo 'AVD creation failure: the dedicated per-run AVD path already exists; refusing to overwrite it.' >&2
  exit 1
fi

printf '\nCreating AVD with avdmanager verbose diagnostics and explicit path %s\n' "$avd_path"
create_log="$RUNNER_TEMP/zevunio-avdmanager-create.log"
set +e
printf 'no\n' | "$avdmanager" --verbose create avd \
  -n "$avd_name" \
  -k "$system_image" \
  -d pixel_7 \
  -p "$avd_path" > "$create_log" 2>&1
create_status=$?
set -e
printf 'avdmanager create exit status: %s\n' "$create_status"
cat "$create_log"
if [[ "$create_status" -ne 0 ]]; then
  printf '\nAVD registrations after failed create (read-only):\n'
  "$avdmanager" list avd || true
  "$emulator" -list-avds || true
  search_roots=("$ANDROID_AVD_HOME" "$HOME/.android/avd" "$HOME/.config/.android/avd")
  discovered_configs="$(find "${search_roots[@]}" -type f -path "*/$avd_name.avd/config.ini" -print 2>/dev/null || true)"
  if [[ -n "$discovered_configs" ]]; then
    printf 'AVD configuration path mismatch. Generated config candidates:\n%s\n' "$discovered_configs"
  else
    echo 'No generated config.ini exists for the requested AVD in the checked Android locations.'
  fi
  echo 'AVD creation failure: verbose avdmanager diagnostics are shown above.' >&2
  exit "$create_status"
fi

if [[ ! -s "$avd_config" ]]; then
  search_roots=("$ANDROID_AVD_HOME" "$HOME/.android/avd" "$HOME/.config/.android/avd")
  discovered_configs="$(find "${search_roots[@]}" -type f -path "*/$avd_name.avd/config.ini" -print 2>/dev/null || true)"
  if [[ -n "$discovered_configs" ]]; then
    printf 'AVD configuration path mismatch: avdmanager generated this AVD outside the explicit path.\n' >&2
    printf 'Expected: %s\nFound:\n%s\n' "$avd_config" "$discovered_configs" >&2
  else
    echo 'AVD creation failure: avdmanager returned successfully but generated no config.ini for the requested AVD.' >&2
  fi
  exit 1
fi

# Validate the generated configuration semantically, not Android Studio-specific metadata.
python3 - "$avd_config" "$ANDROID_HOME" "$image_dir" "$avd_name" <<'PY'
from pathlib import Path
import sys

config_path, sdk_root, expected_image = map(Path, sys.argv[1:4])
avd_name = sys.argv[4]
keys = {'AvdId', 'abi.type', 'image.sysdir.1', 'hw.device.name', 'tag.id'}
values = {}
for line in config_path.read_text(encoding='utf-8-sig').splitlines():
    key, sep, value = line.partition('=')
    key, value = key.strip(), value.strip()
    if not sep or key not in keys:
        continue
    if key in values and values[key] != value:
        sys.exit(f'AVD configuration mismatch: conflicting values for {key}.')
    values[key] = value
for key in sorted(keys):
    print(f'  {key}={values.get(key, "<absent>")}')
# CLI-created AVDs may omit the Android Studio ID. Both manager listings
# below independently verify the actual name and registration path.
if values.get('AvdId') not in (None, '', avd_name):
    sys.exit('AVD configuration mismatch: unexpected AvdId.')
if values.get('abi.type') != 'x86_64':
    sys.exit('AVD configuration mismatch: expected abi.type=x86_64.')
image = values.get('image.sysdir.1')
if not image or (sdk_root / image).resolve() != expected_image.resolve():
    sys.exit('AVD configuration mismatch: unexpected system image path.')
if values.get('tag.id') not in (None, '', 'google_apis'):
    sys.exit('AVD configuration mismatch: unexpected system image tag.')
profile = values.get('hw.device.name', '')
if profile and profile.lower().replace('_', '').replace(' ', '') != 'pixel7':
    sys.exit('AVD configuration mismatch: unexpected hardware profile.')
print('Generated AVD image and ABI verified; checking manager registrations next.')
PY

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
  printf 'AVD configuration path mismatch: the registry does not point to %s.\n' "$avd_path" >&2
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

# Modify only the config that the command just generated and verified.
python3 - "$avd_config" <<'PY'
from pathlib import Path
import sys

config_path = Path(sys.argv[1])
settings = {
    'hw.cpu.ncore': '2',
    'hw.ramSize': '4096',
    'disk.dataPartition.size': '4G',
    'hw.gpu.enabled': 'yes',
    'hw.gpu.mode': 'swiftshader',
}
lines = [line for line in config_path.read_text().splitlines() if line.split('=', 1)[0].strip() not in settings]
lines.extend(f'{key}={value}' for key, value in settings.items())
config_path.write_text('\n'.join(lines) + '\n')
PY

printf 'Verified Pixel 7 AVD config and both registrations. Config path: %s\n' "$avd_config"
printf 'Verified AVD name: %s\n' "$avd_name"
