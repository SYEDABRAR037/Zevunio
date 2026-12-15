import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const importer = resolve(process.cwd(), "scripts/import-institution-directory.mjs");
const csvPath = resolve(process.cwd(), "supabase/reference-data/institutions.csv");
const tempDirectory = mkdtempSync(join(tmpdir(), "zevunio-directory-test-"));

function runImporter(...args) {
  try {
    const stdout = execFileSync(process.execPath, [importer, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { status: 0, stdout: stdout.trim() };
  } catch (error) {
    return {
      status: Number.isInteger(error.status) ? error.status : 1,
      stdout: typeof error.stdout === "string" ? error.stdout : "",
      stderr: typeof error.stderr === "string" ? error.stderr : "",
    };
  }
}

function localDatabaseContainer() {
  const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
  const expected = "supabase_db_Zevunio";
  assert.ok(running.includes(expected), "tests require the running disposable local Zevunio Supabase database");
  return expected;
}

function queryLocalDatabase(sql) {
  return execFileSync("docker", ["exec", localDatabaseContainer(), "psql", "-U", "postgres", "-d", "postgres", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" }).trim();
}

try {
  const source = readFileSync(csvPath, "utf8");
  writeFileSync(join(tempDirectory, "duplicates.csv"), `${source}${source.slice(source.indexOf("\n") + 1)}`);
  const duplicateRun = runImporter("--dry-run", "--file", join(tempDirectory, "duplicates.csv"));
  assert.notEqual(duplicateRun.status, 0, "duplicate source rows must be rejected before database access");
  assert.match(duplicateRun.stderr, /duplicates an institution name and location|duplicates an AISHE code|duplicates a verified alias/);
  process.stdout.write("PASS duplicate institution rows are rejected in dry-run validation\n");

  const firstRun = runImporter();
  assert.equal(firstRun.status, 0, firstRun.stderr || "first local directory import failed");
  const first = JSON.parse(firstRun.stdout).databaseResult;
  const secondRun = runImporter();
  assert.equal(secondRun.status, 0, secondRun.stderr || "repeat local directory import failed");
  const second = JSON.parse(secondRun.stdout).databaseResult;
  assert.equal(first.records, 2);
  assert.equal(second.records, 2);
  assert.equal(second.inserted, 0, "a repeat import must not insert duplicate institutions");
  assert.equal(second.updated, 2, "a repeat import must update the two same source records idempotently");

  const persisted = queryLocalDatabase(`
    select
      (select count(*) from public.colleges where aishe_code='C-42054'),
      (select count(*) from public.college_aliases where lower(alias)='ait'),
      (select count(*) from public.colleges ait join public.colleges university on university.id=ait.affiliating_university_id
        where ait.name='Army Institute of Technology' and university.name='Savitribai Phule Pune University')
  `).split("|").map(Number);
  assert.deepEqual(persisted, [1, 1, 1], "the AISHE code, alias and reviewed university relationship must persist exactly once");
  process.stdout.write("PASS repeated import is idempotent and preserves the verified alias and affiliation\n");
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "Institution directory import test failed."}\n`);
  process.exitCode = 1;
} finally {
  rmSync(tempDirectory, { recursive: true, force: true });
}
