import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statfsSync } from "node:fs";
import os from "node:os";
import { resolve } from "node:path";
import { QA_PROFILE, QA_PROFILE_NAME, QA_PORTS } from "./qa-isolated-env.mjs";

function fail(message) {
  throw new Error("GitHub-hosted QA preflight failed: " + message);
}

function command(binary, args) {
  try {
    return execFileSync(binary, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch {
    fail("required command " + binary + " could not complete.");
  }
}

if (process.env.GITHUB_ACTIONS !== "true" || process.env.CI !== "true") {
  fail("this preflight is restricted to a GitHub-hosted Actions runner.");
}
if (!new Set(["refs/heads/feature/phase-8-flutter-mobile-app", "refs/heads/feature/phase-9d-campus-ambassador"]).has(process.env.GITHUB_REF)) {
  fail("select an explicitly authorized Zevunio Phase 8 or Phase 9D feature branch before dispatch.");
}
if (!new Set(["phase81", "phase9e1"]).has(QA_PROFILE_NAME) || process.env.ZEVUNIO_QA_PUBLIC_DATA_ONLY !== "1") {
  fail("an isolated Phase 8.1 or Phase 9E.1 profile and public-data-only policy must both be enabled.");
}
if (process.platform !== "linux") fail("the runner is not Linux.");
if (Number(process.versions.node.split(".")[0]) !== 22) fail("Node.js 22 is required by this workflow.");

const npmVersion = command("npm", ["--version"]);
if (Number(npmVersion.split(".")[0]) !== 10) fail("npm 10 is required by the locked Node.js 22 toolchain.");
const disk = statfsSync("/");
const freeBytes = disk.bavail * disk.bsize;
const totalBytes = disk.blocks * disk.bsize;
const gib = 1024 ** 3;
const totalMemory = os.totalmem();
console.log("Runner capacity: " + (freeBytes / gib).toFixed(1) + " GiB free of "
  + (totalBytes / gib).toFixed(1) + " GiB; " + (totalMemory / gib).toFixed(1) + " GiB RAM.");
if (freeBytes < 7 * gib) fail("less than 7 GiB remains before browser and Supabase image downloads.");
if (totalMemory < 8 * gib) fail("less than 8 GiB of runner memory is available.");

const docker = command("docker", [
  "version", "--format", "{{.Client.Version}}|{{.Server.Version}}|{{.Server.Os}}|{{.Server.Arch}}",
]);
if (!docker.includes("|linux|")) fail("Docker is not backed by a Linux engine.");
console.log("Docker client/server: " + docker);

const containerNames = command("docker", ["ps", "--all", "--format", "{{.Names}}"]).split(/\r?\n/).filter(Boolean);
if (containerNames.some((name) => name.endsWith("_" + QA_PROFILE.projectId))) {
  fail("a container for the selected QA project exists on the supposedly fresh runner.");
}
const imageCount = command("docker", ["image", "ls", "--quiet"]).split(/\r?\n/).filter(Boolean).length;
console.log("Pre-existing Docker images: " + imageCount + ". The Supabase CLI must pull any missing official images.");

const requiredPorts = [QA_PORTS.app, QA_PORTS.shadow, QA_PORTS.api, QA_PORTS.database, QA_PORTS.mailpit, QA_PORTS.smtp, 57981];
for (const port of requiredPorts) {
  const listener = command("ss", ["-ltnH", "sport = :" + port]);
  if (listener) fail("reserved TCP port " + port + " is already occupied.");
}
console.log("Reserved TCP ports for " + QA_PROFILE_NAME + " are available: " + requiredPorts.join(", ") + ".");

const packageLock = JSON.parse(readFileSync(resolve("package-lock.json"), "utf8"));
const lockedCli = packageLock.packages?.["node_modules/supabase"]?.version;
if (!lockedCli) fail("package-lock.json does not contain the Supabase CLI version.");
const cliOutput = command(resolve("node_modules/.bin/supabase"), ["--version"]);
const cliVersion = cliOutput.match(/\b\d+\.\d+\.\d+\b/)?.[0];
if (cliVersion !== lockedCli) fail("installed Supabase CLI does not match package-lock.json.");
console.log("Node.js " + process.version + ", npm " + npmVersion + ", locked Supabase CLI " + cliVersion + ".");

const migrationCount = readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).length;
const sqlTestCount = readdirSync(resolve("supabase/tests/database")).filter((name) => name.endsWith(".sql")).length;
assert.equal(migrationCount, 78, "The reviewed Phase 9E.1 branch should contain exactly 78 migrations.");
assert.equal(sqlTestCount, 15, "The reviewed Phase 9E.1 branch should contain fifteen pgTAP SQL files.");
const plannedAssertions = readdirSync(resolve("supabase/tests/database"))
  .filter((name) => name.endsWith(".sql"))
  .reduce((sum, name) => sum + Number(readFileSync(resolve("supabase/tests/database", name), "utf8").match(/\bselect\s+plan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0), 0);
assert.equal(plannedAssertions, 866, "The reviewed Phase 9E.1 branch should contain exactly 866 planned assertions.");
console.log("Migration inventory: " + migrationCount + " SQL migrations. pgTAP inventory: " + sqlTestCount + " SQL files and 866 planned assertions.");
console.log("Preflight passed. No local services or database endpoints were contacted.");
