import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const gradle = readFileSync(new URL("../apps/mobile/android/app/build.gradle.kts", import.meta.url), "utf8");

test("Android release builds require a production application ID and external signing material", () => {
  assert.match(gradle, /releaseTaskRequested/);
  assert.match(gradle, /ZEVUNIO_ANDROID_APPLICATION_ID/);
  assert.match(gradle, /ZEVUNIO_ANDROID_KEYSTORE_PATH/);
  assert.match(gradle, /ZEVUNIO_ANDROID_KEYSTORE_PASSWORD/);
  assert.match(gradle, /ZEVUNIO_ANDROID_KEY_ALIAS/);
  assert.match(gradle, /ZEVUNIO_ANDROID_KEY_PASSWORD/);
  assert.match(gradle, /Release builds require a production application ID and a complete external signing configuration/);
  assert.match(gradle, /signingConfig = signingConfigs\.getByName\("zevunioRelease"\)/);
  assert.doesNotMatch(gradle, /signingConfig = signingConfigs\.getByName\("debug"\)/);
});

test("development builds retain the isolated development application identifier", () => {
  assert.match(gradle, /if \(releaseTaskRequested\) releaseApplicationId!! else "com\.zevunio\.mobile\.dev"/);
});

test("production web container uses standalone output and excludes local private files", () => {
  const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");
  const ignore = readFileSync(new URL("../.dockerignore", import.meta.url), "utf8");
  const compose = readFileSync(new URL("../deploy/compose.production.yaml", import.meta.url), "utf8");
  assert.match(config, /output: "standalone"/);
  assert.match(dockerfile, /FROM node:22-bookworm-slim AS runner/);
  assert.match(dockerfile, /USER 10001:10001/);
  assert.match(dockerfile, /HEALTHCHECK/);
  assert.match(dockerfile, /if \[ ! -d public \]; then mkdir -p public; fi/);
  assert.match(compose, /127\.0\.0\.1:\$\{ZEVUNIO_WEB_PORT/);
  assert.match(compose, /read_only: true/);
  assert.match(compose, /cap_drop:[\s\S]*ALL/);
  assert.match(compose, /ZEVUNIO_RUNTIME_ENV_FILE/);
  assert.doesNotMatch(compose, /SUPABASE_SECRET_KEY:\s*"?sb_secret_/);
  assert.match(ignore, /^\.qa$/m);
  assert.match(ignore, /^\.env\.\*$/m);
  assert.match(ignore, /^\*\*\/\.local-test-credentials\.json$/m);
  assert.match(ignore, /^\*\*\/recovery-snapshots\/\*\*$/m);
});
