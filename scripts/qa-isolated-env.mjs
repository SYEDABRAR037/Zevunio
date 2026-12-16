import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const QA_PROJECT_ID = "ZevunioPhase41QA";
export const QA_PORTS = Object.freeze({ api: 56321, database: 56322, shadow: 56320, studio: 56323, mailpit: 56324, analytics: 56327, app: 3300 });
export const QA_CONTAINER = `supabase_db_${QA_PROJECT_ID}`;

function expectedMarkerPath(projectRoot) {
  return resolve(projectRoot, "..", ".zevunio-disposable.json");
}

function readEnvOutput(output) {
  const values = new Map();
  for (const line of output.split(/\r?\n/)) {
    const delimiter = line.indexOf("=");
    if (delimiter < 1) continue;
    values.set(line.slice(0, delimiter), line.slice(delimiter + 1).replace(/^"|"$/g, ""));
  }
  return values;
}

function assertLoopbackUrl(value, port, protocol, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} is missing or malformed; refusing isolated QA work.`);
  }
  if (url.protocol !== protocol || !["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== String(port)) {
    throw new Error(`${name} does not point to the marked disposable QA service; refusing the operation.`);
  }
  return url;
}

export function assertIsolatedQaEnvironment({ projectRoot = process.cwd(), requireServices = false, env = process.env } = {}) {
  const root = resolve(projectRoot);
  const expectedRoot = resolve(root, "..", "project");
  if (root !== expectedRoot || env.ZEVUNIO_QA_PROJECT_ROOT !== root) {
    throw new Error("The command must run from the isolated Phase 4.1 project directory.");
  }
  if (env.ZEVUNIO_QA_MODE !== "1" || env.ZEVUNIO_QA_PROJECT_ID !== QA_PROJECT_ID) {
    throw new Error("The independent disposable QA marker is absent; refusing state-changing test work.");
  }

  const markerPath = expectedMarkerPath(root);
  if (env.ZEVUNIO_QA_MARKER_PATH !== markerPath || !existsSync(markerPath)) {
    throw new Error("The isolated QA marker file does not match this project path.");
  }
  let marker;
  try {
    marker = JSON.parse(readFileSync(markerPath, "utf8"));
  } catch {
    throw new Error("The isolated QA marker is unreadable; refusing state-changing test work.");
  }
  if (marker.disposable !== true || marker.markerVersion !== 1 || marker.projectId !== QA_PROJECT_ID
    || marker.markerId !== env.ZEVUNIO_QA_MARKER_ID
    || marker.ports?.api !== QA_PORTS.api || marker.ports?.database !== QA_PORTS.database
    || marker.ports?.app !== QA_PORTS.app || marker.databaseContainer !== QA_CONTAINER) {
    throw new Error("The isolated QA marker content does not match the expected independent environment.");
  }

  const apiUrl = assertLoopbackUrl(env.NEXT_PUBLIC_SUPABASE_URL ?? "", QA_PORTS.api, "http:", "Supabase API URL");
  assertLoopbackUrl(env.NEXT_PUBLIC_APP_URL ?? "", QA_PORTS.app, "http:", "QA application URL");
  if (env.ZEVUNIO_LOCAL_DB_CONTAINER !== QA_CONTAINER) {
    throw new Error("The database container name does not match the isolated project marker.");
  }

  const configPath = resolve(root, "supabase", "config.jsonc");
  if (!existsSync(configPath)) throw new Error("The isolated Supabase config is missing.");
  const config = readFileSync(configPath, "utf8");
  const projectId = config.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1];
  const configuredPorts = [...config.matchAll(/"port"\s*:\s*(\d+)/g)].map((match) => Number(match[1]));
  if (projectId !== QA_PROJECT_ID || !configuredPorts.includes(QA_PORTS.api) || !configuredPorts.includes(QA_PORTS.database)
    || !configuredPorts.includes(QA_PORTS.studio) || !configuredPorts.includes(QA_PORTS.mailpit)
    || configuredPorts.includes(54321) || configuredPorts.includes(54322)) {
    throw new Error("The isolated project identifier or configured service ports do not match the QA marker.");
  }

  if (requireServices) {
    const output = execFileSync("npx", ["supabase", "status", "--workdir", root, "--output", "env"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...env, SUPABASE_TELEMETRY_DISABLED: "true" },
      maxBuffer: 2 * 1024 * 1024,
    });
    const status = readEnvOutput(output);
    assertLoopbackUrl(status.get("API_URL") ?? "", QA_PORTS.api, "http:", "Running Supabase API");
    const databaseUrl = assertLoopbackUrl(status.get("DB_URL") ?? "", QA_PORTS.database, "postgresql:", "Running Supabase database URL");
    if (databaseUrl.pathname !== "/postgres" || !status.get("SECRET_KEY")?.startsWith("sb_secret_")
      || !status.get("PUBLISHABLE_KEY")?.startsWith("sb_publishable_")) {
      throw new Error("The isolated Supabase stack status is incomplete or points at an unexpected database.");
    }
    const containers = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split(/\r?\n/);
    if (!containers.includes(QA_CONTAINER)) throw new Error("The marked isolated database container is not running.");
  }

  return { projectRoot: root, markerPath, apiPort: apiUrl.port, projectId: QA_PROJECT_ID, databaseContainer: QA_CONTAINER };
}
