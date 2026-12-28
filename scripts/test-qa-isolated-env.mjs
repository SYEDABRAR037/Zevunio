import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { QA_PROJECT_ROOT, QA_REPOSITORY_ROOT, assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

test("the isolated guard rejects a relative or sibling Supabase project path before service access", () => {
  assert.throws(
    () => assertIsolatedQaEnvironment({ projectRoot: resolve(QA_REPOSITORY_ROOT, "supabase"), env: {} }),
    /isolated Phase 4.1 project directory/,
  );
});

test("the isolated guard rejects a mismatched environment root", () => {
  assert.throws(
    () => assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, env: { ZEVUNIO_QA_PROJECT_ROOT: QA_REPOSITORY_ROOT } }),
    /isolated Phase 4.1 project directory/,
  );
});

test("the canonical isolated path is outside the shared Supabase project", () => {
  assert.equal(QA_PROJECT_ROOT, resolve(QA_REPOSITORY_ROOT, ".qa", "phase-4.1-isolated", "project"));
  assert.notEqual(QA_PROJECT_ROOT, QA_REPOSITORY_ROOT);
});
