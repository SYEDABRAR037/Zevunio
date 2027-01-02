# iOS release preparation checklist

Status: preparation only. Full Xcode/Simulator availability was not confirmed in this checkpoint. No signing key, provisioning profile, Apple Developer membership, TestFlight upload or App Store submission was created.

- [ ] Choose and register a production bundle identifier separately from `com.zevunio.mobile.dev`.
- [ ] Set release version/build number and preserve source/build provenance.
- [ ] Build an actual Simulator app and execute critical iOS runtime workflows before claiming native acceptance. Do not infer device success from Flutter tests or Android.
- [ ] Configure signing and provisioning under owner-controlled Apple Developer account only after approval. Protect certificates/private keys and document renewal, recovery and access revocation.
- [ ] Configure Universal Links on an owned HTTPS domain with an `apple-app-site-association` file and exact bundle/team identifiers. Test cold/warm links, email confirmation/recovery and hostile redirect inputs.
- [ ] Publish an approved privacy policy in the app and App Store Connect, accurately inventory data/third parties/retention/deletion, and complete privacy disclosures.
- [ ] Provide account deletion initiation in the app. Apple guidance expects account and associated-data deletion unless retention is legally required. If web completion is necessary, link directly to that page and inform the user of timing. Current Zevunio source records only a request, so it is not compliant completion.
- [ ] Review every native permission, photo-picker purpose, privacy manifest and transitive SDK. Avoid requesting broad photo-library access when the platform picker suffices.
- [ ] Prepare App Store metadata, age rating, review notes, support link and screenshots from actual implemented behavior.
- [ ] Complete TestFlight testing only after separate owner authorization and accepted native workflows.
- [ ] No purchase, signing, upload, TestFlight or submission is authorized by this checklist.

Official references: [Apple App Review Guidelines, section 5.1.1](https://developer.apple.com/app-store/review/guidelines/), [Apple account deletion guidance](https://developer.apple.com/go/?id=ar-ad-support), [Universal Links](https://developer.apple.com/documentation/xcode/supporting-associated-domains).
