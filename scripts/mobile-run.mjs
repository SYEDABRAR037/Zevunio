import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const mode = process.argv[2];
const platform = process.argv[3];
const dryRun = process.argv.includes("--dry-run");

function fail(message) {
  console.error(message);
  process.exit(2);
}

if (!["local", "qa"].includes(mode)) fail("Usage: npm run mobile:run -- <local|qa> <android|ios> [--dry-run]");
if (!["android", "ios"].includes(platform)) fail("Choose android or ios as the target platform.");

function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const split = line.indexOf("=");
    if (split < 1) continue;
    env[line.slice(0, split)] = line.slice(split + 1).replace(/^"|"$/g, "");
  }
  return env;
}

let envPath;
let apiPort;
let appPort;
if (mode === "qa") {
  const markerPath = resolve(root, ".qa/phase-4.1-isolated/.zevunio-disposable.json");
  const projectRoot = resolve(root, ".qa/phase-4.1-isolated/project");
  let marker;
  try {
    marker = JSON.parse(readFileSync(markerPath, "utf8"));
  } catch {
    fail("The isolated QA marker is unavailable. Run the approved QA setup first.");
  }
  if (marker.disposable !== true || marker.markerVersion !== 1 || marker.projectId !== "ZevunioPhase41QA" || marker.databaseContainer !== "supabase_db_ZevunioPhase41QA" || marker.ports?.api !== 56321 || marker.ports?.database !== 56322 || marker.ports?.app !== 3300) {
    fail("The isolated QA marker did not match the reserved project and ports.");
  }
  envPath = resolve(projectRoot, ".env.local");
  apiPort = "56321";
  appPort = "3300";
} else {
  envPath = resolve(root, ".env.local");
  apiPort = "54321";
  appPort = "3000";
}

let values;
try {
  values = parseEnv(readFileSync(envPath, "utf8"));
} catch {
  fail("The selected local environment file is missing.");
}
const supabaseUrl = values.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!publishableKey || publishableKey.startsWith("sb_secret_") || publishableKey.includes("service_role")) {
  fail("A public Supabase publishable key is required. Privileged keys are rejected.");
}
let api;
try {
  api = new URL(supabaseUrl);
} catch {
  fail("The selected local Supabase URL is invalid.");
}
if (api.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(api.hostname) || api.port !== apiPort) {
  fail(`The ${mode} mobile target must use the expected loopback Supabase port ${apiPort}.`);
}

const host = platform === "android" ? "10.0.2.2" : "127.0.0.1";
const flutterArgs = [
  "run",
  `--dart-define=ZEVUNIO_ENV=${mode}`,
  `--dart-define=SUPABASE_URL=http://${host}:${apiPort}`,
  `--dart-define=SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
  `--dart-define=ZEVUNIO_SITE_ORIGIN=http://${host}:${appPort}`,
];

if (dryRun) {
  console.log(JSON.stringify({ mode, platform, apiHost: host, apiPort, appPort, privilegedKeyIncluded: false, command: "flutter run (public key omitted)" }));
  process.exit(0);
}

const flutter = spawn("flutter", flutterArgs, {
  cwd: resolve(root, "apps/mobile"),
  stdio: "inherit",
  shell: false,
});
flutter.on("error", () => fail("Could not start Flutter. Install Flutter and make it available on PATH."));
flutter.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
