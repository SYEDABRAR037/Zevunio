import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const QA_PROJECT_ID = "ZevunioPhase41QA";
export const QA_PORTS = Object.freeze({ api: 56321, database: 56322, shadow: 56320, studio: 56323, mailpit: 56324, analytics: 56327, app: 3300 });
export const QA_CONTAINER = `supabase_db_${QA_PROJECT_ID}`;
export const QA_API_CONTAINER = `supabase_kong_${QA_PROJECT_ID}`;

const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const isQaCheckout = moduleRoot.endsWith(`${sep}.qa${sep}phase-4.1-isolated${sep}project`);
export const QA_REPOSITORY_ROOT = isQaCheckout ? resolve(moduleRoot, "../../..") : moduleRoot;
const canonicalQaProjectRoot = resolve(QA_REPOSITORY_ROOT, ".qa", "phase-4.1-isolated", "project");

export function resolveQaProjectRoot({
  repositoryRoot = QA_REPOSITORY_ROOT,
  requestedRoot,
  allowExternal = false,
} = {}) {
  const canonicalRoot = resolve(repositoryRoot, ".qa", "phase-4.1-isolated", "project");
  if (!requestedRoot || resolve(requestedRoot) === canonicalRoot) return canonicalRoot;
  if (!allowExternal) throw new Error("An external QA project root requires the explicit external-root setting.");
  const root = resolve(requestedRoot);
  const expectedSuffix = `${sep}.qa${sep}phase-4.1-isolated${sep}project`;
  if (!root.endsWith(expectedSuffix) || !existsSync(root) || realpathSync(root) !== root) {
    throw new Error("The external QA root must be an existing, non-symlink Phase 4.1 project directory.");
  }
  const markerPath = resolve(root, "..", ".zevunio-disposable.json");
  if (!existsSync(markerPath)) throw new Error("The external QA root has no independent disposable marker.");
  return root;
}

export const QA_PROJECT_ROOT = resolveQaProjectRoot({
  requestedRoot: process.env.ZEVUNIO_QA_PROJECT_ROOT,
  allowExternal: process.env.ZEVUNIO_QA_EXTERNAL_ROOT === "1",
});
export const QA_EXTERNAL_ROOT = QA_PROJECT_ROOT !== canonicalQaProjectRoot;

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
  const allowedWorkingDirectories = new Set([QA_REPOSITORY_ROOT, QA_PROJECT_ROOT]);
  if (root !== QA_PROJECT_ROOT || !allowedWorkingDirectories.has(resolve(process.cwd())) || env.ZEVUNIO_QA_PROJECT_ROOT !== root) {
    throw new Error("The command must run from the isolated Phase 4.1 project directory.");
  }
  if ((QA_EXTERNAL_ROOT && env.ZEVUNIO_QA_EXTERNAL_ROOT !== "1") || (!QA_EXTERNAL_ROOT && env.ZEVUNIO_QA_EXTERNAL_ROOT === "1")) {
    throw new Error("The explicit external QA root setting does not match the configured project path.");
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
  const apiPort = Number(config.match(/"api"\s*:\s*\{[\s\S]*?"port"\s*:\s*(\d+)/)?.[1]);
  const databasePort = Number(config.match(/"db"\s*:\s*\{[\s\S]*?"port"\s*:\s*(\d+)/)?.[1]);
  const configuredPorts = [...config.matchAll(/"port"\s*:\s*(\d+)/g)].map((match) => Number(match[1]));
  if (projectId !== QA_PROJECT_ID || apiPort !== QA_PORTS.api || databasePort !== QA_PORTS.database
    || !configuredPorts.includes(QA_PORTS.api) || !configuredPorts.includes(QA_PORTS.database)
    || !configuredPorts.includes(QA_PORTS.studio) || !configuredPorts.includes(QA_PORTS.mailpit)
    || configuredPorts.includes(54321) || configuredPorts.includes(54322)) {
    throw new Error("The isolated project identifier or configured service ports do not match the QA marker.");
  }

  if (requireServices) {
    if (QA_EXTERNAL_ROOT) {
      if (!env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")
        || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
        throw new Error("The external QA process environment is missing local Supabase keys.");
      }
      const health = execFileSync("curl", [
        "--silent", "--show-error", "--max-time", "5", "--output", "/dev/null", "--write-out", "%{http_code}",
        new URL("/rest/v1/", apiUrl).toString(),
      ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      const statusCode = Number(health);
      if (!Number.isInteger(statusCode) || statusCode < 200 || statusCode >= 500) {
        throw new Error("The external QA PostgREST loopback endpoint is unhealthy.");
      }
      const databaseIdentity = execFileSync("docker", [
        "exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c",
        "select current_database()||'|'||current_setting('port')",
      ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      if (databaseIdentity !== "postgres|5432") {
        throw new Error("The external QA database identity did not match the expected local PostgreSQL target.");
      }
    } else {
      const output = execFileSync("npx", ["supabase", "status", "--workdir", root, "--output", "env"], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...env, SUPABASE_TELEMETRY_DISABLED: "1" },
        maxBuffer: 2 * 1024 * 1024,
      });
      const status = readEnvOutput(output);
      assertLoopbackUrl(status.get("API_URL") ?? "", QA_PORTS.api, "http:", "Running Supabase API");
      const databaseUrl = assertLoopbackUrl(status.get("DB_URL") ?? "", QA_PORTS.database, "postgresql:", "Running Supabase database URL");
      if (databaseUrl.pathname !== "/postgres" || !status.get("SECRET_KEY")?.startsWith("sb_secret_")
        || !status.get("PUBLISHABLE_KEY")?.startsWith("sb_publishable_")) {
        throw new Error("The isolated Supabase stack status is incomplete or points at an unexpected database.");
      }
    }
    const containers = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split(/\r?\n/);
    if (!containers.includes(QA_CONTAINER) || !containers.includes(QA_API_CONTAINER)) {
      throw new Error("The marked isolated database/API containers are not running.");
    }
    const databaseBinding = execFileSync("docker", ["port", QA_CONTAINER, "5432/tcp"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const apiBinding = execFileSync("docker", ["port", QA_API_CONTAINER, "8000/tcp"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const portsFor = (output) => output.trim().split(/\r?\n/).filter(Boolean).map((line) => Number(line.slice(line.lastIndexOf(":") + 1)));
    if (!portsFor(databaseBinding).length || portsFor(databaseBinding).some((port) => port !== QA_PORTS.database)
      || !portsFor(apiBinding).length || portsFor(apiBinding).some((port) => port !== QA_PORTS.api)) {
      throw new Error("Docker's resolved database/API port mappings do not match the disposable QA project.");
    }
  }

  return { projectRoot: root, markerPath, apiPort: apiUrl.port, projectId: QA_PROJECT_ID, databaseContainer: QA_CONTAINER };
}
