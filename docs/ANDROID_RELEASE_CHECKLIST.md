# Android release preparation checklist

Status: preparation only. No production identifier, signing material, Play Console account or store submission was created. Native runtime acceptance is still pending.

- [ ] Confirm the final production `applicationId` separately from `com.zevunio.mobile.dev`; verify application links and auth callback domains.
- [ ] Increment `version` / `versionCode` under release control and record source commit/build provenance.
- [ ] Generate a release AAB only after owner authorization. Keep keystore outside the repository and CI logs. Use managed signing custody, least privilege, escrow/recovery and rotation policy. No production signing key is currently authorized.
- [ ] Build signed release configuration in a protected CI context. Verify no Supabase service-role secret, bot token, test credential, cleartext dev origin or QA marker is present in bundle/assets.
- [ ] Set Android App Links using an owned HTTPS domain and `assetlinks.json` containing the exact production package and signing fingerprint. Test verified links cold/warm and malformed/hostile destinations on devices.
- [ ] Publish an approved privacy policy and `/account-deletion` implementation. Google Play currently requires both an in-app path and a web resource for account and associated-data deletion requests when users can create accounts. The current request intake is not full deletion; release is blocked until completion and disclosure are truthful.
- [ ] Complete Data Safety answers from actual SDK/backend behavior, including authentication, profile data, verification images, photos, notifications, identifiers, storage, third parties, retention and deletion. Review every transitive native SDK.
- [ ] Review requested permissions and native picker purpose strings. Prefer system photo picker. No location, contacts, SMS or background access without an approved feature purpose.
- [ ] Prepare listing text, screenshots, age rating and content declarations from real implemented behavior. Do not claim verification or endorsement beyond current evidence.
- [ ] Run current Play policy pre-launch report, staged internal testing, crash-free and accessibility review. Record actual device/runtime acceptance.
- [ ] Define staged rollout, alert thresholds, rollback/stop rollout authority, support contact and incident response before production.
- [ ] No purchase, signing, publishing or rollout is authorized by this checklist.

Official references: [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en), [Google Play User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311), [Android App Links](https://developer.android.com/training/app-links/verify-android-applinks).

## Current hosted-emulator status

The owner selected GitHub-hosted emulators. The previous attempt stopped before emulator boot because `/dev/kvm` was not readable/writable by the workflow user. A targeted workflow correction now requests owner-only device permissions for that ephemeral user and verifies the result. Source-level AVD-path regression passed, but no new hosted emulator run has executed. The next action is a manual `emulator-only` workflow dispatch against `feature/phase-9d-campus-ambassador`; native smoke and authenticated workflows remain blocked until that infrastructure scope boots successfully. Do not claim Android acceptance from Flutter tests, workflow YAML checks or APK compilation.


## Release signing safeguard

The Gradle release variant no longer selects the debug key. Any task whose Gradle task name includes `release` now requires a valid production application ID and an existing keystore path, keystore password, key alias and key password from external Gradle properties or environment variables. Missing values fail during configuration. Debug/development builds retain `com.zevunio.mobile.dev`. No signing material was created or supplied, and no signed release artifact was built. Configure the values only in the approved release secret store.
