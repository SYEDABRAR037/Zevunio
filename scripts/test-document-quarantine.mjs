import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import { processDocumentQuarantineCleanupJob } from "./verification-maintenance.mjs";

const root = resolve(new URL("..", import.meta.url).pathname);
const require = createRequire(import.meta.url);
const loaded = new Map();
function load(relative) {
  const file = resolve(root, relative.endsWith(".ts") ? relative : `${relative}.ts`);
  if (loaded.has(file)) return loaded.get(file).exports;
  const source = readFileSync(file, "utf8");
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
  const currentModule = { exports: {} };
  loaded.set(file, currentModule);
  const localRequire = (name) => name === "server-only" ? {}
    : name.startsWith(".") ? load(resolve(dirname(file), name).replace(`${root}/`, ""))
      : require(name);
  new Function("require", "module", "exports", "process", "Buffer", js)(localRequire, currentModule, currentModule.exports, process, Buffer);
  return currentModule.exports;
}
const { scanAndPromoteVerificationDocument } = load("src/features/privacy/server/verification-quarantine");
const owner = "2b5e7e50-0ec3-4f21-a2f0-1d7a98b1db61";
const target = `${owner}/f225e54a-7b5e-4f0d-a2d9-6f73549765aa.jpg`;
const cleanBytes = Buffer.from("synthetic re-encoded JPEG bytes");

function fakeClient({ uploadFails = false, moveFails = false, moveFailsAfterPromotion = false, removeFails = false } = {}) {
  const objects = new Map();
  const transitions = [];
  const client = {
    objects,
    transitions,
    async rpc(name, args) {
      if (name === "begin_document_quarantine") return { data: true, error: null };
      if (name === "advance_document_quarantine") { transitions.push(args.p_state); return { data: true, error: null }; }
      throw new Error("unexpected synthetic RPC");
    },
    storage: {
      from(bucket) {
        return {
          async upload(path, bytes) {
            if (uploadFails) return { error: new Error("synthetic upload failure") };
            objects.set(`${bucket}:${path}`, Buffer.from(bytes));
            return { error: null };
          },
          async move(from, to, options) {
            if (moveFails) return { error: new Error("synthetic move failure") };
            const source = `${bucket}:${from}`;
            const destination = `${options?.destinationBucket ?? bucket}:${to}`;
            const bytes = objects.get(source);
            if (!bytes) return { error: new Error("missing quarantine source") };
            objects.delete(source);
            objects.set(destination, bytes);
            if (moveFailsAfterPromotion) return { error: new Error("synthetic ambiguous move failure") };
            return { error: null };
          },
          async remove(paths) {
            if (removeFails) return { error: new Error("synthetic remove failure") };
            for (const path of paths) objects.delete(`${bucket}:${path}`);
            return { error: null };
          },
          async list(path, options) {
            const prefix = path ? `${bucket}:${path}/` : `${bucket}:`;
            const name = options.search;
            const data = [...objects.keys()].filter((key) => key.startsWith(prefix) && key.endsWith(`/${name}`))
              .map(() => ({ name }));
            return { data, error: null };
          },
        };
      },
    },
  };
  return client;
}

test("clean evidence is persisted in quarantine, scanned, moved into its private review bucket, and marked promoted", async () => {
  const client = fakeClient();
  const result = await scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "student", targetBucket: "student-verification",
    targetPath: target, bytes: cleanBytes, scan: async () => "clean",
  });
  assert.equal(result, "clean");
  assert.equal(client.objects.has(`student-verification:${target}`), true);
  assert.equal([...client.objects.keys()].some((key) => key.startsWith("zevunio-document-quarantine:")), false);
  assert.deepEqual(client.transitions, ["quarantined", "scanning", "promoted"]);
});

test("infected evidence never reaches the review bucket and becomes cleanup eligible", async () => {
  const client = fakeClient();
  const result = await scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "student", targetBucket: "student-verification",
    targetPath: target, bytes: cleanBytes, scan: async () => "infected",
  });
  assert.equal(result, "infected");
  assert.equal(client.objects.has(`student-verification:${target}`), false);
  assert.deepEqual(client.transitions, ["quarantined", "scanning", "rejected"]);
});

test("quarantine upload failure fails closed before scanner execution", async () => {
  const client = fakeClient({ uploadFails: true });
  let scanned = false;
  const result = await scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "student", targetBucket: "student-verification",
    targetPath: target, bytes: cleanBytes, scan: async () => { scanned = true; return "clean"; },
  });
  assert.equal(result, "unavailable");
  assert.equal(scanned, false);
  assert.deepEqual(client.transitions, ["rejected"]);
});

test("quarantine promotion rejects a destination owned by a different subject", async () => {
  const client = fakeClient();
  const result = await scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "student", targetBucket: "student-verification",
    targetPath: `9ae9a3d4-ff6a-4679-bc45-cc5c3b8d6505/f225e54a-7b5e-4f0d-a2d9-6f73549765aa.jpg`,
    bytes: cleanBytes, scan: async () => "clean",
  });
  assert.equal(result, "unavailable");
  assert.equal(client.objects.size, 0);
});

test("promotion failure does not claim clean evidence", async () => {
  const client = fakeClient({ moveFails: true });
  const result = await scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "organisation", targetBucket: "organisation-verification",
    targetPath: `${owner}/7de8a26f-5ac7-40a5-abd2-fd580c3f3e5a.jpg`,
    bytes: cleanBytes, scan: async () => "clean",
  });
  assert.equal(result, "unavailable");
  assert.equal([...client.objects.keys()].some((key) => key.startsWith("organisation-verification:")), false);
  assert.deepEqual(client.transitions, ["quarantined", "scanning", "rejected"]);
});

test("ambiguous Storage move removes a destination that may have been created before the error", async () => {
  const client = fakeClient({ moveFailsAfterPromotion: true });
  const result = await scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "student", targetBucket: "student-verification",
    targetPath: target, bytes: cleanBytes, scan: async () => "clean",
  });
  assert.equal(result, "unavailable");
  assert.equal(client.objects.has(`student-verification:${target}`), false);
  assert.deepEqual(client.transitions, ["quarantined", "scanning", "rejected"]);
});

test("unconfirmed promotion cleanup throws so the caller can retain its cleanup reservation", async () => {
  const client = fakeClient({ moveFailsAfterPromotion: true, removeFails: true });
  await assert.rejects(scanAndPromoteVerificationDocument({
    client, subjectId: owner, documentKind: "student", targetBucket: "student-verification",
    targetPath: target, bytes: cleanBytes, scan: async () => "clean",
  }), /could not be cleaned safely/);
  assert.equal(client.objects.has(`student-verification:${target}`), true);
  assert.deepEqual(client.transitions, ["quarantined", "scanning"]);
});

test("cleanup accepts only claimed quarantine keys, confirms absence, and records retry state", async () => {
  const removed = [];
  const makeAdmin = ({ deleteFails = false } = {}) => ({
    storage: { from: (bucket) => ({
      async list(path, options) {
        return { data: deleteFails && bucket === "zevunio-document-quarantine" ? [{ name: options.search }] : [], error: null };
      },
      async remove(paths) { removed.push([bucket, ...paths]); return { error: deleteFails ? new Error("synthetic") : null }; },
    }) },
    async rpc(name, args) {
      assert.equal(name, "finish_document_quarantine_cleanup");
      assert.equal(typeof args.p_success, "boolean");
      return { data: true, error: null };
    },
  });
  const key = "pending/90000000-0000-4000-8000-000000000001.jpg";
  const good = await processDocumentQuarantineCleanupJob(makeAdmin(), { item_id: "id", object_path: key, claim_token: "lease" });
  assert.deepEqual(good, { completed: 1, retried: 0, abandoned: 0 });
  const retry = await processDocumentQuarantineCleanupJob(makeAdmin({ deleteFails: true }), { item_id: "id", object_path: key, claim_token: "lease" });
  assert.deepEqual(retry, { completed: 0, retried: 1, abandoned: 0 });
  const invalid = await processDocumentQuarantineCleanupJob(makeAdmin(), { item_id: "id", object_path: "../private.jpg", claim_token: "lease" });
  assert.deepEqual(invalid, { completed: 0, retried: 0, abandoned: 1 });
});
