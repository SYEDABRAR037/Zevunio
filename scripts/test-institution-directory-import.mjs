import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (process.env.ZEVUNIO_QA_MODE === "1") {
  const { assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
  assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
}
const publicDataOnly = process.env.ZEVUNIO_QA_PUBLIC_DATA_ONLY === "1";
if (publicDataOnly) {
  const { assertPublicDataOnlyQaRunner } = await import("./qa-isolated-env.mjs");
  assertPublicDataOnlyQaRunner(process.env);
}

const importer = resolve(process.cwd(), "scripts/import-institution-directory.mjs");
const privateCuratedCsvPath = resolve(process.cwd(), "supabase/reference-data/institutions.csv");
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
  if (publicDataOnly && existsSync(privateCuratedCsvPath)) {
    throw new Error("Public-data-only CI snapshot unexpectedly contains the permission-review institution CSV.");
  } else if (existsSync(privateCuratedCsvPath)) {
    const privateSource = readFileSync(privateCuratedCsvPath, "utf8");
    writeFileSync(join(tempDirectory, "private-duplicates.csv"), `${privateSource.trimEnd()}\n${privateSource.slice(privateSource.indexOf("\n") + 1).trimEnd()}\n`);
    const privateDuplicateRun = runImporter("--dry-run", "--file", join(tempDirectory, "private-duplicates.csv"));
    assert.notEqual(privateDuplicateRun.status, 0, "duplicate private curated rows must be rejected before database access");
    assert.match(privateDuplicateRun.stderr, /duplicates an institution name and location|duplicates an AISHE code|duplicates a verified alias/);
    process.stdout.write("PASS duplicate private curated rows are rejected in dry-run validation\n");

    const privateFirstRun = runImporter("--file", "supabase/reference-data/institutions.csv");
    assert.equal(privateFirstRun.status, 0, privateFirstRun.stderr || "first private curated import failed");
    const privateFirst = JSON.parse(privateFirstRun.stdout).databaseResult;
    const privateSecondRun = runImporter("--file", "supabase/reference-data/institutions.csv");
    assert.equal(privateSecondRun.status, 0, privateSecondRun.stderr || "repeat private curated import failed");
    const privateSecond = JSON.parse(privateSecondRun.stdout).databaseResult;
    assert.equal(privateFirst.records, 2);
    assert.equal(privateSecond.records, 2);
    assert.equal(privateSecond.inserted, 0, "a repeat private import must not insert duplicate institutions");
    assert.equal(privateSecond.updated, 2, "a repeat private import must update the same source records idempotently");

    const persisted = queryLocalDatabase(`
      select
        (select count(*) from public.colleges where source_license_status='permission-review-required'),
        (select count(*) from public.college_aliases a join public.colleges c on c.id=a.college_id
          where c.source_license_status='permission-review-required'),
      (select count(distinct lower(btrim(a.alias))) from public.college_aliases a join public.colleges c on c.id=a.college_id
        where c.source_license_status='permission-review-required'),
        (select count(*) from public.colleges c where c.source_license_status='permission-review-required'
          and c.affiliating_university_id is not null)
    `).split("|").map(Number);
    assert.deepEqual(persisted, [2, 2, 2, 1], "both distinct curated aliases and affiliation metadata must persist exactly once");
    process.stdout.write("PASS private curated import idempotency and provenance/alias/affiliation assertions\n");
  } else {
    process.stdout.write("SKIP permission-review CSV import assertions; CI uses the licensed CC0 snapshot and synthetic fixtures only\n");
  }

  const source = readFileSync(nationalCsvPath, "utf8");
  const firstDataRow = source.slice(source.indexOf("\n") + 1).split(/\r?\n/, 1)[0];
  const duplicateSourcePath = join(tempDirectory, "wikidata-institutions-2026-12-15.csv");
  writeFileSync(duplicateSourcePath, `${source.trimEnd()}\n${firstDataRow}\n`);
  const duplicateRun = runImporter("--dry-run", "--file", duplicateSourcePath);
  assert.notEqual(duplicateRun.status, 0, "duplicate source rows must be rejected before database access");
  assert.match(duplicateRun.stderr, /duplicates Wikidata item/);
  process.stdout.write("PASS duplicate Wikidata source rows are rejected in dry-run validation\n");

  const nationalDryRun = runImporter("--dry-run", "--file", nationalCsvPath);
  assert.equal(nationalDryRun.status, 0, nationalDryRun.stderr || "national source dry-run failed");
  const nationalDryRunReport = JSON.parse(nationalDryRun.stdout);
  assert.equal(nationalDryRunReport.validRecords, 26281);
  assert.equal(nationalDryRunReport.possibleExactDuplicateNames, 24);
  assert.equal(nationalDryRunReport.states.length, 35);
  assert.equal(nationalDryRunReport.licenseReviewRequired, false, "CC0 records do not require a license grant");
  assert.equal(nationalDryRunReport.provenanceReviewRequired, true, "Wikidata records remain unverified reference data");

  const nationalFirstRun = runImporter();
  assert.equal(nationalFirstRun.status, 0, nationalFirstRun.stderr || "first national snapshot import failed");
  const nationalFirst = JSON.parse(nationalFirstRun.stdout).databaseResult;
  assert.equal(nationalFirst.records, 26281);
  assert.equal(nationalFirst.inserted + nationalFirst.updated, 26281);
  const nationalSecondRun = runImporter();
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
