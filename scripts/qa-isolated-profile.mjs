import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const profiles = new Set(["phase41", "phase81"]);
const [, , profile, action, ...args] = process.argv;
if (!profiles.has(profile)) throw new Error("Select exactly one allowlisted QA profile, phase41 or phase81.");
if (!action) throw new Error("A QA operation is required.");

const scriptPath = resolve(fileURLToPath(new URL("./qa-isolated.mjs", import.meta.url)));
const result = spawnSync(process.execPath, [scriptPath, action, ...args], {
  cwd: process.cwd(),
  env: { ...process.env, ZEVUNIO_QA_PROFILE: profile },
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
