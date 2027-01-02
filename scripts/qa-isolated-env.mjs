import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const QA_PROFILES = Object.freeze({
  phase41: Object.freeze({
    name: "phase41",
    projectId: "ZevunioPhase41QA",
    rootName: "phase-4.1-isolated",
    markerVersion: 1,
    loopbackOnly: false,
    networkName: null,
    excludeServices: Object.freeze([]),
    ports: Object.freeze({ api: 56321, database: 56322, shadow: 56320, studio: 56323, mailpit: 56324, smtp: 56325, analytics: 56327, edgeInspector: 56328, pooler: 56329, app: 3300 }),
  }),
  phase81: Object.freeze({
    name: "phase81",
    projectId: "ZevunioPhase81QA",
    rootName: "phase-8.1-isolated",
    markerVersion: 2,
    loopbackOnly: true,
    networkName: "zevunio_phase81_qa_loopback",
    excludeServices: Object.freeze(["imgproxy", "postgres-meta", "studio", "edge-runtime", "logflare", "vector", "supavisor"]),
    ports: Object.freeze({ api: 57321, database: 57322, shadow: 57320, studio: 57323, mailpit: 57324, smtp: 57325, analytics: 57327, edgeInspector: 57328, pooler: 57329, app: 3400 }),
  }),
  phase9e1: Object.freeze({
    name: "phase9e1",
    projectId: "ZevunioPhase9E1QA",
    rootName: "phase-9e1-isolated",
    markerVersion: 1,
    loopbackOnly: true,
    networkName: "zevunio_phase9e1_qa_loopback",
    excludeServices: Object.freeze(["imgproxy", "postgres-meta", "studio", "edge-runtime", "logflare", "vector", "supavisor"]),
    ports: Object.freeze({ api: 58321, database: 58322, shadow: 58320, studio: 58323, mailpit: 58324, smtp: 58325, analytics: 58327, edgeInspector: 58328, pooler: 58329, app: 3500 }),
  }),
});

export function resolveQaProfile(name = "phase41") {
  if (typeof name !== "string" || !Object.hasOwn(QA_PROFILES, name)) {
    throw new Error("The requested isolated QA profile is not allowlisted.");
  }
  return QA_PROFILES[name];
}

export const QA_PROFILE_NAME = process.env.ZEVUNIO_QA_PROFILE ?? "phase41";
export const QA_PROFILE = resolveQaProfile(QA_PROFILE_NAME);
export const QA_PROJECT_ID = QA_PROFILE.projectId;
export const QA_PORTS = QA_PROFILE.ports;
export const QA_CONTAINER = `supabase_db_${QA_PROJECT_ID}`;
export const QA_API_CONTAINER = `supabase_kong_${QA_PROJECT_ID}`;
export const QA_STORAGE_CONTAINER = `supabase_storage_${QA_PROJECT_ID}`;

const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const profileSuffix = `${sep}.qa${sep}${QA_PROFILE.rootName}${sep}project`;
const isQaCheckout = moduleRoot.endsWith(profileSuffix);
export const QA_REPOSITORY_ROOT = isQaCheckout ? resolve(moduleRoot, "../../..") : moduleRoot;
const canonicalQaProjectRoot = resolve(QA_REPOSITORY_ROOT, ".qa", QA_PROFILE.rootName, "project");

export function resolveQaProjectRoot({
  repositoryRoot = QA_REPOSITORY_ROOT,
  requestedRoot,
  allowExternal = false,
} = {}) {
  const canonicalRoot = resolve(repositoryRoot, ".qa", QA_PROFILE.rootName, "project");
  if (!requestedRoot || resolve(requestedRoot) === canonicalRoot) return canonicalRoot;
  if (!allowExternal) throw new Error("An external QA project root requires the explicit external-root setting.");
  const root = resolve(requestedRoot);
  const expectedSuffix = `${sep}.qa${sep}${QA_PROFILE.rootName}${sep}project`;
  if (!root.endsWith(expectedSuffix) || !existsSync(root) || realpathSync(root) !== root) {
    throw new Error("The external QA root must be an existing, non-symlink project directory for the selected allowlisted profile.");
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

export function configuredServicePorts(config) {
  return [...config.matchAll(/(?:"port"|"shadow_port"|"smtp_port"|"inspector_port")\s*:\s*(\d+)/g)]
    .map((match) => Number(match[1]));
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

export function assertQaProfileIdentity({ marker, env, profileName = QA_PROFILE_NAME, requireCredentials = false }) {
  const profile = resolveQaProfile(profileName);
  const markerPortNames = profile.name === "phase41"
    ? ["api", "database", "shadow", "studio", "mailpit", "analytics", "app"]
    : Object.keys(profile.ports);
  if ((env.ZEVUNIO_QA_PROFILE ?? "phase41") !== profile.name || env.ZEVUNIO_QA_MODE !== "1"
    || env.ZEVUNIO_QA_PROJECT_ID !== profile.projectId) {
    throw new Error("The independent disposable QA profile identity does not match the selected allowlisted profile.");
  }
  if (marker?.disposable !== true || marker.markerVersion !== profile.markerVersion
    || (marker.profile ?? "phase41") !== profile.name || marker.projectId !== profile.projectId
    || marker.markerId !== env.ZEVUNIO_QA_MARKER_ID
    || marker.databaseContainer !== `supabase_db_${profile.projectId}`
    || markerPortNames.some((name) => marker.ports?.[name] !== profile.ports[name])) {
    throw new Error("The independent disposable QA marker does not match the selected profile.");
  }
  const apiUrl = assertLoopbackUrl(env.NEXT_PUBLIC_SUPABASE_URL ?? "", profile.ports.api, "http:", "Supabase API URL");
  assertLoopbackUrl(env.NEXT_PUBLIC_APP_URL ?? "", profile.ports.app, "http:", "QA application URL");
  if (env.ZEVUNIO_LOCAL_DB_CONTAINER !== `supabase_db_${profile.projectId}`) {
    throw new Error("The database container name does not match the selected QA profile.");
  }
  if (profile.loopbackOnly && (marker.networkName !== profile.networkName
    || !Array.isArray(marker.excludedServices)
    || JSON.stringify(marker.excludedServices) !== JSON.stringify(profile.excludeServices))) {
    throw new Error("The loopback QA marker has an unexpected network or service-exclusion policy.");
  }
  if (requireCredentials && (!env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")
    || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_"))) {
    throw new Error("The selected local QA environment is missing required client/server credentials.");
  }
  return { profile, apiUrl };
}

export function assertLoopbackProbeEvidence({ expectedPort, dockerPortOutput, hostConfigBindings, effectiveBindings, listenerOutput }) {
  const dockerLines = String(dockerPortOutput ?? "").trim().split(/\r?\n/).filter(Boolean);
  const selectedPortOutput = `127.0.0.1:${expectedPort}`;
  const listedPortOutput = `8080/tcp -> ${selectedPortOutput}`;
  if (dockerLines.length !== 1 || ![selectedPortOutput, listedPortOutput].includes(dockerLines[0].trim())) {
    throw new Error("The loopback probe did not resolve to exactly one IPv4 loopback Docker port mapping.");
  }
  const requested = hostConfigBindings?.["8080/tcp"];
  if (!Array.isArray(requested) || requested.length !== 1
    || (requested[0].HostIp && requested[0].HostIp !== "127.0.0.1")
    || String(requested[0].HostPort) !== String(expectedPort)) {
    throw new Error("The loopback probe's requested Docker binding is malformed or unexpected.");
  }
  const effective = effectiveBindings?.["8080/tcp"];
  if (!Array.isArray(effective) || effective.length !== 1 || effective[0].HostIp !== "127.0.0.1"
    || String(effective[0].HostPort) !== String(expectedPort)) {
    throw new Error("The loopback probe's effective Docker binding is not IPv4 loopback only.");
  }
  const listeners = String(listenerOutput ?? "").trim().split(/\r?\n/).filter(Boolean);
  if (listeners.some((line) => !new RegExp(`(?:^|\\s)127\\.0\\.0\\.1:${expectedPort}(?:\\s|$)`).test(line))) {
    throw new Error("A wildcard, IPv6 or unexpected host listener was found for the loopback probe.");
  }
  return { listenerCount: listeners.length };
}

export function normalizeDarwinListenerEvidence(lsofOutput, expectedPort) {
  const lines = String(lsofOutput ?? "").trim().split(/\r?\n/).filter(Boolean);
  const addresses = [];
  for (const line of lines) {
    // lsof always emits a PID field, even when only the name field is selected.
    // Its file-descriptor field is likewise mandatory in this output mode.
    if (/^[pf]\d+$/.test(line)) continue;
    if (!line.startsWith("n")) throw new Error("lsof returned malformed listener evidence.");
    const address = line.slice(1);
    if (!address.endsWith(`:${expectedPort}`)) throw new Error("lsof returned a listener for an unexpected port.");
    addresses.push(`LISTEN 0 0 ${address} *:*`);
  }
  return addresses.join("\n");
}

/** Select a usable IPv4 address from the interface named by macOS's default route. */
export function parseDarwinDefaultRouteIPv4(routeOutput, interfaceOutput) {
  const interfaceName = String(routeOutput ?? "").match(/^\s*interface:\s*([A-Za-z0-9._-]{1,32})\s*$/m)?.[1];
  if (!interfaceName) return null;
  const candidates = String(interfaceOutput ?? "").split(/\r?\n/)
    .map((line) => line.match(/^\s*inet\s+([0-9.]+)(?:\s|$)/)?.[1])
    .filter((value) => typeof value === "string");
  for (const value of candidates) {
    const octets = value.split(".").map(Number);
    if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) continue;
    if (octets[0] === 0 || octets[0] === 127 || octets[0] >= 224 || (octets[0] === 169 && octets[1] === 254)
      || value === "255.255.255.255") continue;
    return value;
  }
  return null;
}

export function isPublicDataOnlyQa(env = process.env) {
  return env.ZEVUNIO_QA_PUBLIC_DATA_ONLY === "1";
}

export function assertPublicDataOnlyQaRunner(env = process.env) {
  if (isPublicDataOnlyQa(env) && (env.CI !== "true" || env.GITHUB_ACTIONS !== "true")) {
    throw new Error("Public-data-only QA mode is restricted to the GitHub Actions runner.");
  }
  return isPublicDataOnlyQa(env);
}

export function shouldExcludePermissionReviewDataset(relativePath, publicDataOnly) {
  return publicDataOnly && relativePath.replaceAll("\\", "/") === "supabase/reference-data/institutions.csv";
}

export function assertLoopbackPublishedBindings(bindings) {
  if (!Array.isArray(bindings) || bindings.some((line) => typeof line !== "string" || !/->\s*127\.0\.0\.1:\d+$/.test(line))) {
    throw new Error("A published QA service is not restricted to the IPv4 loopback address.");
  }
  return true;
}

/** Validate the host mapping Docker chooses when the caller omits HostIp. */
export function assertDefaultLoopbackBindingEvidence({ expectedPort, dockerPortOutput, hostConfigBindings, effectiveBindings }) {
  const requested = hostConfigBindings?.["8080/tcp"];
  const effective = effectiveBindings?.["8080/tcp"];
  const lines = String(dockerPortOutput ?? "").trim().split(/\r?\n/).filter(Boolean);
  if (lines.length !== 1 || ![`127.0.0.1:${expectedPort}`, `8080/tcp -> 127.0.0.1:${expectedPort}`].includes(lines[0].trim())) {
    throw new Error("Docker's default published-port binding is not IPv4 loopback only.");
  }
  if (!Array.isArray(requested) || requested.length !== 1 || requested[0].HostIp || String(requested[0].HostPort) !== String(expectedPort)) {
    throw new Error("The default-binding probe did not omit an explicit Docker host address.");
  }
  if (!Array.isArray(effective) || effective.length !== 1 || effective[0].HostIp !== "127.0.0.1"
      || String(effective[0].HostPort) !== String(expectedPort)) {
    throw new Error("Docker's default published-port binding is not IPv4 loopback only.");
  }
  return true;
}

export function assertIsolatedQaEnvironment({ projectRoot = process.cwd(), requireServices = false, env = process.env } = {}) {
  const root = resolve(projectRoot);
  const allowedWorkingDirectories = new Set([QA_REPOSITORY_ROOT, QA_PROJECT_ROOT]);
  if (root !== QA_PROJECT_ROOT || !allowedWorkingDirectories.has(resolve(process.cwd())) || env.ZEVUNIO_QA_PROJECT_ROOT !== root) {
    throw new Error("The command must run from the isolated project directory for the selected QA profile.");
  }
  if ((QA_EXTERNAL_ROOT && env.ZEVUNIO_QA_EXTERNAL_ROOT !== "1") || (!QA_EXTERNAL_ROOT && env.ZEVUNIO_QA_EXTERNAL_ROOT === "1")) {
    throw new Error("The explicit external QA root setting does not match the configured project path.");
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
  const { apiUrl } = assertQaProfileIdentity({ marker, env, requireCredentials: requireServices });

  const configPath = resolve(root, "supabase", "config.jsonc");
  if (!existsSync(configPath)) throw new Error("The isolated Supabase config is missing.");
  const config = readFileSync(configPath, "utf8");
  const projectId = config.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1];
  const apiPort = Number(config.match(/"api"\s*:\s*\{[\s\S]*?"port"\s*:\s*(\d+)/)?.[1]);
  const databasePort = Number(config.match(/"db"\s*:\s*\{[\s\S]*?"port"\s*:\s*(\d+)/)?.[1]);
  const configuredPorts = configuredServicePorts(config);
  const expectedConfigPorts = [QA_PORTS.api, QA_PORTS.database, QA_PORTS.shadow, QA_PORTS.studio, QA_PORTS.mailpit,
    QA_PORTS.smtp, QA_PORTS.analytics, QA_PORTS.edgeInspector, QA_PORTS.pooler];
  if (projectId !== QA_PROJECT_ID || apiPort !== QA_PORTS.api || databasePort !== QA_PORTS.database
    || expectedConfigPorts.some((port) => !configuredPorts.includes(port))
    || configuredPorts.includes(54321) || configuredPorts.includes(54322)) {
    throw new Error("The isolated project identifier or configured service ports do not match the QA marker.");
  }

  if (requireServices) {
    if (QA_EXTERNAL_ROOT) {
      assertQaProfileIdentity({ marker, env, requireCredentials: true });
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
    const containers = execFileSync("docker", ["ps", "--filter", `label=com.docker.compose.project=${QA_PROJECT_ID}`, "--format", "{{.Names}}"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split(/\r?\n/).filter(Boolean);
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

    if (QA_PROFILE.loopbackOnly) {
      if (marker.networkName !== QA_PROFILE.networkName || !marker.networkId) {
        throw new Error("The loopback QA marker is missing its dedicated network identity.");
      }
      const network = execFileSync("docker", ["network", "inspect", marker.networkName,
        "--format", '{{.Id}}|{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}|{{index .Labels "com.zevunio.qa.profile"}}|{{index .Labels "com.zevunio.qa.marker-id"}}'],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split("|");
      if (network[0] !== marker.networkId || network[1] !== "127.0.0.1" || network[2] !== QA_PROFILE_NAME || network[3] !== marker.markerId) {
        throw new Error("The dedicated QA Docker network is missing, mismatched or not loopback-bound.");
      }
      for (const name of containers) {
        const bindings = execFileSync("docker", ["port", name], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
        if (bindings) assertLoopbackPublishedBindings(bindings.split(/\r?\n/));
      }
      for (const containerName of [QA_CONTAINER, QA_API_CONTAINER, QA_STORAGE_CONTAINER]) {
        const identity = execFileSync("docker", ["inspect", containerName, "--format",
          '{{index .Config.Labels "com.docker.compose.project"}}|{{range $name,$network := .NetworkSettings.Networks}}{{$network.NetworkID}}{{end}}'],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split("|");
        if (identity[0] !== QA_PROJECT_ID || identity[1] !== marker.networkId) {
          throw new Error("A protected QA service is attached to an unexpected Docker project or network.");
        }
      }
      const databaseVolume = execFileSync("docker", ["inspect", QA_CONTAINER, "--format",
        '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}'],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      const storageVolume = execFileSync("docker", ["inspect", QA_STORAGE_CONTAINER, "--format",
        '{{range .Mounts}}{{if eq .Destination "/mnt"}}{{.Name}}{{end}}{{end}}'],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      if (databaseVolume !== `supabase_db_${QA_PROJECT_ID}` || storageVolume !== `supabase_storage_${QA_PROJECT_ID}`
        || databaseVolume === "supabase_db_Zevunio" || databaseVolume === "supabase_db_ZevunioPhase41QA"
        || storageVolume === "supabase_storage_Zevunio" || storageVolume === "supabase_storage_ZevunioPhase41QA") {
        throw new Error("The new QA database or Storage volume is absent or not independent.");
      }
    }

    const databaseIdentity = execFileSync("docker", ["exec", QA_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-c",
      "select current_database()||'|'||current_setting('port')"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    if (databaseIdentity !== "postgres|5432") {
      throw new Error("The isolated QA database identity did not match the verified local PostgreSQL service.");
    }
  }

  return { projectRoot: root, markerPath, apiPort: apiUrl.port, projectId: QA_PROJECT_ID, databaseContainer: QA_CONTAINER };
}
