import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (process.env.ZEVUNIO_QA_MODE === "1") {
  const { assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
  assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
}

const importer = resolve(process.cwd(), "scripts/import-institution-directory.mjs");
const csvPath = resolve(process.cwd(), "supabase/reference-data/institutions.csv");
const nationalCsvPath = resolve(process.cwd(), "supabase/reference-data/wikidata-institutions-2026-12-15.csv");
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
  const expected = process.env.ZEVUNIO_LOCAL_DB_CONTAINER ?? "supabase_db_Zevunio";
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

  const nationalDryRun = runImporter("--dry-run", "--file", nationalCsvPath);
  assert.equal(nationalDryRun.status, 0, nationalDryRun.stderr || "national source dry-run failed");
  const nationalDryRunReport = JSON.parse(nationalDryRun.stdout);
  assert.equal(nationalDryRunReport.validRecords, 26281);
  assert.equal(nationalDryRunReport.possibleExactDuplicateNames, 24);
  assert.equal(nationalDryRunReport.states.length, 35);
  assert.equal(nationalDryRunReport.licenseReviewRequired, false, "CC0 records do not require a license grant");
  assert.equal(nationalDryRunReport.provenanceReviewRequired, true, "Wikidata records remain unverified reference data");

  const nationalFirstRun = runImporter("--file", nationalCsvPath);
  assert.equal(nationalFirstRun.status, 0, nationalFirstRun.stderr || "first national snapshot import failed");
  const nationalFirst = JSON.parse(nationalFirstRun.stdout).databaseResult;
  assert.equal(nationalFirst.records, 26281);
  assert.equal(nationalFirst.inserted + nationalFirst.updated, 26281);
  const nationalSecondRun = runImporter("--file", nationalCsvPath);
  assert.equal(nationalSecondRun.status, 0, nationalSecondRun.stderr || "repeat national snapshot import failed");
  const nationalSecond = JSON.parse(nationalSecondRun.stdout).databaseResult;
  assert.equal(nationalSecond.records, 26281);
  assert.equal(nationalSecond.inserted, 0, "a repeat national import must not insert duplicate QID rows");
  assert.equal(nationalSecond.updated, 26281, "a repeat national import updates the same source-keyed records");
  const nationalPersisted = queryLocalDatabase(`
    select
      (select count(*) from public.colleges where source_system='wikidata'),
      (select count(distinct source_institution_id) from public.colleges where source_system='wikidata'),
      (select count(*) from public.college_aliases where alias='VIT' and provenance_status='supplementary_unverified')
  `).split("|").map(Number);
  assert.deepEqual(nationalPersisted, [26281, 26281, 1], "the CC0 rows and unverified alias persist exactly once");
  process.stdout.write("PASS national CC0 dry-run, source-key idempotency, duplicate reporting and unverified alias provenance\n");
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "Institution directory import test failed."}\n`);
  process.exitCode = 1;
} finally {
  rmSync(tempDirectory, { recursive: true, force: true });
}
