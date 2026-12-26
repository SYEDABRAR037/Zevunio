import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { QA_CONTAINER, QA_PORTS, QA_PROJECT_ID, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const qaRoot = join(repositoryRoot, ".qa", "phase-4.1-isolated");
const projectRoot = join(qaRoot, "project");
const markerPath = join(qaRoot, ".zevunio-disposable.json");

function say(message) {
  process.stdout.write(`${message}\n`);
}

function redact(text) {
  return String(text)
    .replace(/\b(sb_secret_[A-Za-z0-9_-]+)/g, "[REDACTED_SECRET]")
    .replace(/\b(sb_publishable_[A-Za-z0-9_-]+)/g, "[REDACTED_PUBLISHABLE_KEY]")
    .replace(/\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_JWT]")
    .replace(/^(SECRET_KEY|SERVICE_ROLE_KEY|ANON_KEY|JWT_SECRET|S3_PROTOCOL_ACCESS_KEY_ID|S3_PROTOCOL_ACCESS_KEY_SECRET)=.*$/gm, "$1=[REDACTED]");
}

function run(binary, args, { cwd = projectRoot, env = process.env, quiet = false } = {}) {
  const result = execFileSync(binary, args, {
    cwd,
    env: { ...env, SUPABASE_TELEMETRY_DISABLED: "true" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
  });
  if (!quiet && result.trim()) process.stdout.write(redact(result));
  return result;
}

function runPackage(script, env = loadQaEnv(), args = []) {
  say(`\n$ npm run ${script}`);
  run("npm", ["run", script, ...(args.length ? ["--", ...args] : [])], { cwd: projectRoot, env });
}

function runNpx(args, env = loadQaEnv()) {
  say(`\n$ npx ${args.join(" ")}`);
  run("npx", args, { cwd: projectRoot, env });
}

async function recordCheck(results, label, operation) {
  say(`\n[QA] ${label}`);
  try {
    await operation();
    results.push({ name: label, status: "passed" });
    say(`[PASS] ${label}`);
  } catch (error) {
    const detail = redact([error instanceof Error ? error.message : "Command failed.", error?.stdout, error?.stderr].filter(Boolean).join("\n"));
    const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const logPath = join(qaRoot, `${safeName}.log`);
    writeFileSync(logPath, detail.slice(-120_000), { mode: 0o600 });
    chmodSync(logPath, 0o600);
    results.push({ name: label, status: "failed", log: logPath });
    say(`[FAIL] ${label} (sanitized output saved to ignored QA logs)`);
  }
}

function parseEnvFile(contents) {
  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const delimiter = line.indexOf("=");
    if (delimiter < 1 || line.startsWith("#")) continue;
    values[line.slice(0, delimiter)] = line.slice(delimiter + 1).replace(/^"|"$/g, "");
  }
  return values;
}

function loadQaEnv() {
  const envPath = join(projectRoot, ".env.local");
  if (!existsSync(envPath)) throw new Error("The isolated QA environment has not been started.");
  return { ...process.env, ...parseEnvFile(readFileSync(envPath, "utf8")), SUPABASE_TELEMETRY_DISABLED: "true" };
}

function environmentFromSupabaseStatus() {
  const output = run("npx", ["supabase", "status", "--workdir", projectRoot, "--output", "env"], { quiet: true });
  return parseEnvFile(output);
}

function requireEmptyQaPath() {
  if (existsSync(markerPath) || existsSync(projectRoot) || existsSync(qaRoot)) {
    throw new Error("An unmarked or existing QA directory was found. Refusing to overwrite or remove it.");
  }
}

function shouldCopy(sourcePath) {
  const rel = relative(repositoryRoot, sourcePath);
  if (!rel) return true;
  const parts = rel.split(sep);
  const blocked = new Set([".git", ".next", "node_modules", ".qa", ".supabase", ".vercel", ".codex", ".agents", "test-results", "playwright-report", "coverage", "dist", "out"]);
  if (parts.some((part) => blocked.has(part) || part === ".temp")) return false;
  const name = parts.at(-1) ?? "";
  if (name.startsWith(".env") && name !== ".env.example") return false;
  if (name === ".local-test-credentials.json" || name.endsWith(".dump") || name.endsWith(".backup")) return false;
  return true;
}

function updateIsolatedSupabaseConfig() {
  const configPath = join(projectRoot, "supabase", "config.jsonc");
  let config = readFileSync(configPath, "utf8");
  const replacements = [
    [/"project_id"\s*:\s*"Zevunio"/, `"project_id": "${QA_PROJECT_ID}"`],
    [/"port"\s*:\s*54321/, `"port": ${QA_PORTS.api}`],
    [/"port"\s*:\s*54322/, `"port": ${QA_PORTS.database}`],
    [/"shadow_port"\s*:\s*54320/, `"shadow_port": ${QA_PORTS.shadow}`],
    [/"port"\s*:\s*54329/, `"port": 56329`],
    [/"port"\s*:\s*54323/, `"port": ${QA_PORTS.studio}`],
    [/"port"\s*:\s*54324/, `"port": ${QA_PORTS.mailpit}`],
    [/"smtp_port"\s*:\s*54325/, `"smtp_port": 56325`],
    [/"port"\s*:\s*54327/, `"port": ${QA_PORTS.analytics}`],
    [/"inspector_port"\s*:\s*8083/, `"inspector_port": 56328`],
    [/http:\/\/127\.0\.0\.1:3000/g, `http://127.0.0.1:${QA_PORTS.app}`],
    [/http:\/\/localhost:3000/g, `http://localhost:${QA_PORTS.app}`],
  ];
  for (const [pattern, replacement] of replacements) {
    if (pattern.test(config)) config = config.replace(pattern, replacement);
    else if (!String(pattern).includes("http")) throw new Error(`Could not safely relocate a Supabase config value: ${pattern}.`);
    pattern.lastIndex = 0;
  }
  // The full disposable browser suite performs many legitimate account and
  // route-role sign-ins within Supabase Auth's five-minute per-IP window. Raise
  // only this copied QA project's quota; tracked local and production policy
  // remain unchanged and cannot consume this setting.
  const qaAuthRateLimit = config.replace(/("sign_in_sign_ups"\s*:\s*)30/, "$1 300");
  if (qaAuthRateLimit === config) throw new Error("Could not configure the isolated synthetic Auth test quota.");
  config = qaAuthRateLimit;
  // This value is raised only in the copied disposable QA project so mobile
  // integration can exercise signup, resend and recovery through Mailpit.
  // Tracked local and production email limits remain unchanged.
  const qaEmailRateLimit = config.replace(/("email_sent"\s*:\s*)2/, "$1 30");
  if (qaEmailRateLimit === config) throw new Error("Could not configure the isolated Mailpit email test quota.");
  config = qaEmailRateLimit;
  writeFileSync(configPath, config);
}

function createIsolatedProject() {
  requireEmptyQaPath();
  mkdirSync(qaRoot, { recursive: true });
  mkdirSync(projectRoot);
  for (const name of readdirSync(repositoryRoot)) {
    const sourcePath = join(repositoryRoot, name);
    if (shouldCopy(sourcePath)) cpSync(sourcePath, join(projectRoot, name), { recursive: true, filter: shouldCopy });
  }
  symlinkSync(join(repositoryRoot, "node_modules"), join(projectRoot, "node_modules"), "dir");
  updateIsolatedSupabaseConfig();
  const marker = {
    disposable: true,
    markerVersion: 1,
    markerId: randomBytes(24).toString("hex"),
    projectId: QA_PROJECT_ID,
    databaseContainer: QA_CONTAINER,
    createdAt: new Date().toISOString(),
    ports: { ...QA_PORTS, shadow: QA_PORTS.shadow, studio: QA_PORTS.studio, mailpit: QA_PORTS.mailpit },
  };
  writeFileSync(markerPath, `${JSON.stringify(marker, null, 2)}\n`, { mode: 0o600, flag: "wx" });
  chmodSync(markerPath, 0o600);
  return marker;
}

function syncIsolatedSources() {
  if (!existsSync(projectRoot) || !existsSync(markerPath)) throw new Error("Refusing to synchronize an unmarked QA directory.");
  readMarker();
  for (const name of readdirSync(repositoryRoot)) {
    const sourcePath = join(repositoryRoot, name);
    if (shouldCopy(sourcePath)) cpSync(sourcePath, join(projectRoot, name), { recursive: true, force: true, filter: shouldCopy });
  }
  updateIsolatedSupabaseConfig();
  const isolatedNodeModules = join(projectRoot, "node_modules");
  if (!existsSync(isolatedNodeModules)) symlinkSync(join(repositoryRoot, "node_modules"), isolatedNodeModules, "dir");
}

function readMarker() {
  if (!existsSync(markerPath) || !existsSync(projectRoot)) throw new Error("No initialized isolated QA project exists.");
  const marker = JSON.parse(readFileSync(markerPath, "utf8"));
  if (marker.disposable !== true || marker.markerVersion !== 1 || marker.projectId !== QA_PROJECT_ID || marker.databaseContainer !== QA_CONTAINER) {
    throw new Error("The QA directory marker is invalid. No files or databases were changed.");
  }
  return marker;
}

function processEnvironment(marker, status = {}) {
  const content = [
    "NEXT_PUBLIC_APP_URL=http://127.0.0.1:3300",
    `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${QA_PORTS.api}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY ?? ""}`,
    `SUPABASE_SECRET_KEY=${status.SECRET_KEY ?? ""}`,
    `ZEVUNIO_QA_MODE=1`,
    `ZEVUNIO_QA_PROJECT_ID=${QA_PROJECT_ID}`,
    `ZEVUNIO_QA_PROJECT_ROOT=${projectRoot}`,
    `ZEVUNIO_QA_MARKER_PATH=${markerPath}`,
    `ZEVUNIO_QA_MARKER_ID=${marker.markerId}`,
    `ZEVUNIO_LOCAL_DB_CONTAINER=${QA_CONTAINER}`,
    `ZEVUNIO_LOCAL_MAILPIT_URL=http://127.0.0.1:${QA_PORTS.mailpit}`,
    `PLAYWRIGHT_APP_PORT=${QA_PORTS.app}`,
    "",
  ].join("\n");
  writeFileSync(join(projectRoot, ".env.local"), content, { mode: 0o600 });
  chmodSync(join(projectRoot, ".env.local"), 0o600);
  return { ...process.env, ...parseEnvFile(content), SUPABASE_TELEMETRY_DISABLED: "true" };
}

function restApiIsHealthy() {
  try {
    const httpStatus = execFileSync("curl", [
      "--silent", "--show-error", "--max-time", "3", "--output", "/dev/null", "--write-out", "%{http_code}",
      `http://127.0.0.1:${QA_PORTS.api}/rest/v1/`,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const statusCode = Number(httpStatus);
    return Number.isInteger(statusCode) && statusCode >= 200 && statusCode < 500;
  } catch {
    return false;
  }
}

function statusIsRunning() {
  try {
    run("npx", ["supabase", "status", "--workdir", projectRoot, "--output", "env"], { quiet: true });
    // `supabase status` can succeed while one container is stopped. In
    // particular, PostgREST can exit after `db reset` while Kong and the
    // database are still running. Check the endpoint the QA suite actually
    // uses before treating the stack as ready.
    return restApiIsHealthy();
  } catch {
    return false;
  }
}

function writeEnvironmentFromStatus(marker) {
  const status = environmentFromSupabaseStatus();
  let apiPort;
  let databasePort;
  try {
    apiPort = new URL(status.API_URL ?? "").port;
    const databaseUrl = new URL(status.DB_URL ?? "");
    databasePort = databaseUrl.port;
    if (databaseUrl.pathname !== "/postgres") databasePort = "";
  } catch {
    throw new Error("Supabase returned malformed local endpoints; refusing to write the QA environment.");
  }
  if (apiPort !== String(QA_PORTS.api) || databasePort !== String(QA_PORTS.database)
    || !status.PUBLISHABLE_KEY?.startsWith("sb_publishable_") || !status.SECRET_KEY?.startsWith("sb_secret_")) {
    throw new Error("Supabase returned an unexpected endpoint or missing local keys; refusing to write the QA environment.");
  }
  return processEnvironment(marker, status);
}

function startSupabase(marker) {
  if (!statusIsRunning()) {
    say(`Starting isolated Supabase project ${QA_PROJECT_ID} on its reserved QA ports.`);
    run("npx", ["supabase", "start", "--workdir", projectRoot, "--log-level", "error"], { quiet: true });
    if (!restApiIsHealthy()) {
      // The CLI may regard the remaining containers as running and leave a
      // cleanly-exited PostgREST container stopped. Start only this project's
      // known PostgREST container, then fail closed if its loopback route is
      // still unhealthy.
      try {
        run("docker", ["start", `supabase_rest_${QA_PROJECT_ID}`], { quiet: true });
      } catch {
        // The health check below provides the actionable failure without
        // surfacing container configuration or environment values.
      }
    }
    if (!restApiIsHealthy()) throw new Error("The isolated PostgREST service did not become healthy on its reserved loopback port.");
  }
  const env = writeEnvironmentFromStatus(marker);
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  return env;
}

async function prepare() {
  const marker = existsSync(markerPath) ? (syncIsolatedSources(), readMarker()) : createIsolatedProject();
  startSupabase(marker);
  const env = loadQaEnv();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  say(`Resetting only the marked disposable database ${QA_PROJECT_ID} at port ${QA_PORTS.database}.`);
  run("npx", ["supabase", "db", "reset", "--workdir", projectRoot, "--yes"], { env });
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  // Database reset can stop PostgREST while leaving Kong and PostgreSQL
  // healthy. Recheck and restore the API before any REST-backed import or test.
  startSupabase(marker);
  runPackage("db:import:institutions", env);
  runPackage("db:import:institutions:national", env);
  runPackage("db:seed:opportunities", env);
  runPackage("db:bootstrap:test-users", env);
  say(`Isolated QA project is prepared with the migration chain, public institution reference data, synthetic opportunities and synthetic role accounts. Playwright starts the app at http://127.0.0.1:${QA_PORTS.app} during browser checks.`);
}

async function runFullQa() {
  // A complete regression run must start from a known state. Browser and
  // retention scenarios intentionally create persistent history, so merely
  // reusing the marked project's current database makes later runs depend on
  // which scenarios were run previously. prepare() verifies the independent
  // project marker before resetting only this disposable QA database, then
  // reloads synthetic fixtures and credentials.
  await prepare();
  let env = loadQaEnv();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
  for (const artifactDirectory of ["test-results", "playwright-report"]) {
    const artifactPath = resolve(projectRoot, artifactDirectory);
    if (!artifactPath.startsWith(`${projectRoot}/`) || artifactPath === projectRoot) {
      throw new Error("Refusing to clear a browser artifact path outside the isolated QA project.");
    }
    rmSync(artifactPath, { recursive: true, force: true });
  }
  const results = [];
  for (const check of ["db:lint", "db:test", "db:test:api", "db:test:notifications", "db:benchmark:notifications", "qa:isolated:academic-catalog", "qa:isolated:search-matrix", "db:types", "db:test:retention", "lint", "typecheck"]) {
    await recordCheck(results, `npm run ${check}`, () => runPackage(check, env));
  }
  await recordCheck(results, "npm run build", () => runPackage("build", env));
  await recordCheck(results, "npm audit", () => {
    say("$ npm audit");
    run("npm", ["audit"], { cwd: projectRoot, env });
  });
  await recordCheck(results, "Playwright browser suite", () => runNpx(["playwright", "test"], env));
  await recordCheck(results, "authenticated opportunity performance suite", () => runPackage("qa:performance", env));
  const summaryPath = join(qaRoot, "qa-summary.json");
  writeFileSync(summaryPath, `${JSON.stringify({ completedAt: new Date().toISOString(), projectId: QA_PROJECT_ID, results }, null, 2)}\n`, { mode: 0o600 });
  chmodSync(summaryPath, 0o600);
  const failed = results.filter((result) => result.status !== "passed");
  say(`\nQA command sequence completed: ${results.length - failed.length}/${results.length} checks passed; ${failed.length} failed. Summary: ${summaryPath}`);
  if (failed.length) process.exitCode = 1;
}

async function stopIsolatedProject() {
  const marker = readMarker();
  assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env: loadQaEnv() });
  run("npx", ["supabase", "stop", "--project-id", marker.projectId, "--workdir", projectRoot], { quiet: true });
  say(`Stopped only the isolated Supabase project ${marker.projectId}; its disposable volumes and local test report remain under .qa/phase-4.1-isolated/.`);
}

function usage() {
  return "Usage: node scripts/qa-isolated.mjs <start|prepare|browser|test|retention|notifications|notification-performance|performance|stop>";
}

async function main() {
  const action = process.argv[2];
  if (action === "start") {
    const marker = existsSync(markerPath) ? (syncIsolatedSources(), readMarker()) : createIsolatedProject();
    startSupabase(marker);
    say(`Isolated Supabase is available at http://127.0.0.1:${QA_PORTS.api}. Start the QA app in ${projectRoot} with npm run dev -- --hostname 127.0.0.1 --port ${QA_PORTS.app}.`);
  } else if (action === "prepare") await prepare();
  else if (action === "browser") {
    // Some browser workflows create immutable moderation history. Rebuild only
    // the separately marked disposable QA project so every standalone browser
    // run starts from the same fixtures without rotating referenced accounts.
    await prepare();
    const env = loadQaEnv();
    assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
    try {
      // The QA Playwright config uses `next start` to avoid dev-server HMR/RSC
      // instability in long browser journeys. Build only inside the isolated
      // checkout after validating its independent environment marker.
      runPackage("db:types", env);
      runPackage("build", env);
      runNpx(["playwright", "test", ...process.argv.slice(3)], env);
    } catch (error) {
      const details = [error?.stdout, error?.stderr].filter(Boolean).map((value) => String(value)).join("\n");
      if (details) say(redact(details));
      throw error;
    }
  }
  else if (action === "test") await runFullQa();
  else if (action === "stop") await stopIsolatedProject();
  else if (action === "retention" || action === "notifications" || action === "notification-performance" || action === "performance") {
    syncIsolatedSources();
    readMarker();
    const env = loadQaEnv();
    assertIsolatedQaEnvironment({ projectRoot, requireServices: true, env });
    const packageCommand = action === "retention" ? "db:test:retention"
      : action === "notifications" ? "db:test:notifications"
        : action === "notification-performance" ? "db:benchmark:notifications"
          : "qa:performance";
    runPackage(packageCommand, env, action === "performance" ? process.argv.slice(3) : []);
  } else throw new Error(usage());
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "The isolated QA operation failed.";
  process.stderr.write(`${redact(message)}\n`);
  process.exitCode = 1;
});
