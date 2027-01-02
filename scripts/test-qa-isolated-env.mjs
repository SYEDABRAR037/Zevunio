import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import {
  QA_PROJECT_ROOT,
  QA_PROFILE,
  QA_REPOSITORY_ROOT,
  assertIsolatedQaEnvironment,
  assertDefaultLoopbackBindingEvidence,
  assertLoopbackPublishedBindings,
  assertLoopbackProbeEvidence,
  normalizeDarwinListenerEvidence,
  parseDarwinDefaultRouteIPv4,
  assertPublicDataOnlyQaRunner,
  assertQaProfileIdentity,
  configuredServicePorts,
  resolveQaProfile,
  shouldExcludePermissionReviewDataset,
} from "./qa-isolated-env.mjs";

test("the isolated guard rejects a relative or sibling Supabase project path before service access", () => {
  assert.throws(
    () => assertIsolatedQaEnvironment({ projectRoot: resolve(QA_REPOSITORY_ROOT, "supabase"), env: {} }),
    /isolated project directory/,
  );
});

test("the isolated guard rejects a mismatched environment root", () => {
  assert.throws(
    () => assertIsolatedQaEnvironment({ projectRoot: QA_PROJECT_ROOT, env: { ZEVUNIO_QA_PROJECT_ROOT: QA_REPOSITORY_ROOT } }),
    /isolated project directory/,
  );
});

test("the canonical isolated path is outside the shared Supabase project", () => {
  assert.equal(QA_PROJECT_ROOT, resolve(QA_REPOSITORY_ROOT, ".qa", QA_PROFILE.rootName, "project"));
  assert.notEqual(QA_PROJECT_ROOT, QA_REPOSITORY_ROOT);
});

function validPhase81Identity() {
  const profile = resolveQaProfile("phase81");
  const marker = {
    disposable: true,
    markerVersion: profile.markerVersion,
    profile: profile.name,
    markerId: "a".repeat(48),
    projectId: profile.projectId,
    databaseContainer: `supabase_db_${profile.projectId}`,
    networkName: profile.networkName,
    networkId: "b".repeat(64),
    excludedServices: [...profile.excludeServices],
    ports: { ...profile.ports },
  };
  const env = {
    ZEVUNIO_QA_PROFILE: profile.name,
    ZEVUNIO_QA_MODE: "1",
    ZEVUNIO_QA_PROJECT_ID: profile.projectId,
    ZEVUNIO_QA_MARKER_ID: marker.markerId,
    ZEVUNIO_LOCAL_DB_CONTAINER: marker.databaseContainer,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${profile.ports.api}`,
    NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${profile.ports.app}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_synthetic-test-value",
    SUPABASE_SECRET_KEY: "sb_secret_synthetic-test-value",
  };
  return { profile, marker, env };
}

test("the second QA profile is explicitly allowlisted and has an independent identity", () => {
  const { profile, marker, env } = validPhase81Identity();
  assert.equal(profile.projectId, "ZevunioPhase81QA");
  assert.equal(profile.ports.api, 57321);
  assert.equal(profile.ports.database, 57322);
  assert.equal(profile.ports.app, 3400);
  assert.doesNotThrow(() => assertQaProfileIdentity({ marker, env, requireCredentials: true, profileName: "phase81" }));
  assert.throws(() => resolveQaProfile("production"), /not allowlisted/);
});

test("Phase 9E.1 has a unique project, marker root, loopback network and non-overlapping ports", () => {
  const profile = resolveQaProfile("phase9e1");
  const phase81 = resolveQaProfile("phase81");
  assert.equal(profile.projectId, "ZevunioPhase9E1QA");
  assert.equal(profile.rootName, "phase-9e1-isolated");
  assert.equal(profile.networkName, "zevunio_phase9e1_qa_loopback");
  assert.equal(profile.loopbackOnly, true);
  assert.equal(profile.ports.api, 58321);
  assert.equal(profile.ports.database, 58322);
  assert.equal(profile.ports.app, 3500);
  assert.notEqual(profile.projectId, phase81.projectId);
  assert.notEqual(profile.networkName, phase81.networkName);
  assert.ok(Object.values(profile.ports).every((port) => !Object.values(phase81.ports).includes(port)));
  const marker = { disposable: true, markerVersion: profile.markerVersion, profile: profile.name, markerId: "d".repeat(48), projectId: profile.projectId,
    databaseContainer: `supabase_db_${profile.projectId}`, networkName: profile.networkName, networkId: "e".repeat(64),
    excludedServices: [...profile.excludeServices], ports: { ...profile.ports } };
  const env = { ZEVUNIO_QA_PROFILE: profile.name, ZEVUNIO_QA_MODE: "1", ZEVUNIO_QA_PROJECT_ID: profile.projectId,
    ZEVUNIO_QA_MARKER_ID: marker.markerId, ZEVUNIO_LOCAL_DB_CONTAINER: marker.databaseContainer,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${profile.ports.api}`, NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${profile.ports.app}` };
  assert.doesNotThrow(() => assertQaProfileIdentity({ marker, env, profileName: "phase9e1" }));
  assert.throws(() => resolveQaProfile("phase9e2"), /not allowlisted/);
});

test("QA service-port parsing includes the shadow database port", () => {
  const ports = configuredServicePorts(readFileSync(resolve(QA_REPOSITORY_ROOT, "supabase/config.jsonc"), "utf8"));
  assert.ok(ports.includes(54320));
  assert.ok(ports.includes(54322));
});

test("Phase 8.1 QA rejects original and regular local database/API targets", () => {
  const identity = validPhase81Identity();
  for (const port of ["54321", "56321"]) {
    const env = { ...identity.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${port}` };
    assert.throws(() => assertQaProfileIdentity({ ...identity, env, profileName: "phase81" }), /does not point to the marked disposable QA service/);
  }
  const phase41 = { ...identity.env, ZEVUNIO_QA_PROJECT_ID: "ZevunioPhase41QA", ZEVUNIO_LOCAL_DB_CONTAINER: "supabase_db_ZevunioPhase41QA" };
  assert.throws(() => assertQaProfileIdentity({ ...identity, env: phase41, profileName: "phase81" }), /identity does not match/);
});

test("Phase 8.1 QA rejects wrong marker, project, container and port values", () => {
  const identity = validPhase81Identity();
  assert.throws(() => assertQaProfileIdentity({ ...identity, marker: { ...identity.marker, projectId: "Zevunio" }, profileName: "phase81" }), /marker does not match/);
  assert.throws(() => assertQaProfileIdentity({ ...identity, marker: { ...identity.marker, markerId: "c".repeat(48) }, profileName: "phase81" }), /marker does not match/);
  assert.throws(() => assertQaProfileIdentity({ ...identity, marker: { ...identity.marker, databaseContainer: "supabase_db_Zevunio" }, profileName: "phase81" }), /marker does not match/);
  assert.throws(() => assertQaProfileIdentity({ ...identity, marker: { ...identity.marker, ports: { ...identity.marker.ports, database: 54322 } }, profileName: "phase81" }), /marker does not match/);
  assert.throws(() => assertQaProfileIdentity({ ...identity, env: { ...identity.env, ZEVUNIO_QA_PROFILE: "phase41" }, profileName: "phase81" }), /identity does not match/);
});

test("Phase 8.1 QA requires both local credential classes", () => {
  const identity = validPhase81Identity();
  for (const env of [
    { ...identity.env, SUPABASE_SECRET_KEY: "" },
    { ...identity.env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
  ]) {
    assert.throws(() => assertQaProfileIdentity({ ...identity, env, requireCredentials: true, profileName: "phase81" }), /missing required client\/server credentials/);
  }
});

test("loopback QA refuses wildcard and IPv6 published bindings", () => {
  assert.equal(assertLoopbackPublishedBindings(["5432/tcp -> 127.0.0.1:57322"]), true);
  for (const value of ["5432/tcp -> 0.0.0.0:57322", "5432/tcp -> [::]:57322", "5432/tcp -> ::1:57322"]) {
    assert.throws(() => assertLoopbackPublishedBindings([value]), /not restricted to the IPv4 loopback/);
  }
});

test("Docker default published-port behavior must resolve to IPv4 loopback before Supabase startup", () => {
  const safe = {
    expectedPort: 57982,
    dockerPortOutput: "8080/tcp -> 127.0.0.1:57982",
    hostConfigBindings: { "8080/tcp": [{ HostIp: "", HostPort: "57982" }] },
    effectiveBindings: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "57982" }] },
  };
  assert.equal(assertDefaultLoopbackBindingEvidence(safe), true);
  for (const dockerPortOutput of ["8080/tcp -> 0.0.0.0:57982", "8080/tcp -> [::]:57982", "8080/tcp -> ::1:57982"]) {
    assert.throws(() => assertDefaultLoopbackBindingEvidence({ ...safe, dockerPortOutput }), /default published-port binding is not IPv4 loopback only/);
  }
  for (const hostAddress of ["0.0.0.0", "::", "::1"]) {
    assert.throws(() => assertDefaultLoopbackBindingEvidence({
      ...safe,
      effectiveBindings: { "8080/tcp": [{ HostIp: hostAddress, HostPort: "57982" }] },
    }), /default published-port binding is not IPv4 loopback only/);
  }
  assert.throws(() => assertDefaultLoopbackBindingEvidence({
    ...safe,
    hostConfigBindings: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "57982" }] },
  }), /did not omit an explicit Docker host address/);
});

test("Phase 9E.1 default-binding preflight precedes any Supabase service start", () => {
  const source = readFileSync(resolve(QA_REPOSITORY_ROOT, "scripts/qa-isolated.mjs"), "utf8");
  const startBody = source.slice(source.indexOf("function startSupabase(marker)"), source.indexOf("async function prepare()"));
  assert.ok(startBody.indexOf("verifyDefaultLoopbackPublishing(marker)") < startBody.indexOf('run("npx", args, { quiet: true })'));
});

test("the fresh-runner loopback probe accepts both Docker port formats and rejects unsafe mappings", () => {
  const base = {
    expectedPort: 57981,
    dockerPortOutput: "8080/tcp -> 127.0.0.1:57981",
    hostConfigBindings: { "8080/tcp": [{ HostIp: "", HostPort: "57981" }] },
    effectiveBindings: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "57981" }] },
    listenerOutput: "LISTEN 0 4096 127.0.0.1:57981 0.0.0.0:*",
  };
  assert.deepEqual(assertLoopbackProbeEvidence(base), { listenerCount: 1 });
  assert.deepEqual(assertLoopbackProbeEvidence({
    ...base,
    hostConfigBindings: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "57981" }] },
  }), { listenerCount: 1 });
  // Docker prints HOST_IP:HOST_PORT when PRIVATE_PORT is supplied, and
  // PRIVATE_PORT -> HOST_IP:HOST_PORT when listing all published ports.
  assert.deepEqual(assertLoopbackProbeEvidence({
    ...base,
    dockerPortOutput: "127.0.0.1:57981",
  }), { listenerCount: 1 });
  for (const dockerPortOutput of ["0.0.0.0:57981", "[::]:57981", "::1:57981"]) {
    assert.throws(() => assertLoopbackProbeEvidence({ ...base, dockerPortOutput }),
      /exactly one IPv4 loopback Docker port mapping/);
  }
  assert.throws(() => assertLoopbackProbeEvidence({
    ...base,
    dockerPortOutput: ["8080/tcp -> 127.0.0.1:57981", "8081/tcp -> 127.0.0.1:57982"].join(String.fromCharCode(10)),
  }), /exactly one IPv4 loopback Docker port mapping/);
  for (const effectiveHost of ["0.0.0.0", "::", "::1"]) {
    assert.throws(() => assertLoopbackProbeEvidence({
      ...base,
      effectiveBindings: { "8080/tcp": [{ HostIp: effectiveHost, HostPort: "57981" }] },
    }), /effective Docker binding is not IPv4 loopback only/);
  }
  assert.throws(() => assertLoopbackProbeEvidence({
    ...base,
    dockerPortOutput: "8080/tcp -> 0.0.0.0:57981",
  }), /exactly one IPv4 loopback Docker port mapping/);
  assert.throws(() => assertLoopbackProbeEvidence({
    ...base,
    listenerOutput: "LISTEN 0 4096 [::]:57981 [::]:*",
  }), /wildcard, IPv6 or unexpected host listener/);
});

test("Darwin lsof listener evidence is normalized without accepting wildcard or IPv6 listeners", () => {
  assert.equal(normalizeDarwinListenerEvidence("p1234\nf12\nn127.0.0.1:57981\n", 57981),
    "LISTEN 0 0 127.0.0.1:57981 *:*");
  assert.equal(normalizeDarwinListenerEvidence("", 57981), "");
  for (const evidence of ["p1234\nn127.0.0.1:57982", "unexpected"]) {
    assert.throws(() => normalizeDarwinListenerEvidence(evidence, 57981));
  }
  for (const address of ["*", "0.0.0.0", "[::]", "[::1]"]) {
    assert.throws(() => assertLoopbackProbeEvidence({
      expectedPort: 57981,
      dockerPortOutput: "8080/tcp -> 127.0.0.1:57981",
      hostConfigBindings: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "57981" }] },
      effectiveBindings: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "57981" }] },
      listenerOutput: normalizeDarwinListenerEvidence(`p1234\nn${address}:57981`, 57981),
    }), /wildcard, IPv6 or unexpected host listener/);
  }
});

test("Darwin loopback probe selects only a usable address on the default-route interface", () => {
  assert.equal(parseDarwinDefaultRouteIPv4("destination: default\ninterface: en0\n", "lo0: flags=8049\n inet 127.0.0.1\n en0: flags=8863\n inet 192.168.5.8 netmask 0xffffff00\n"), "192.168.5.8");
  assert.equal(parseDarwinDefaultRouteIPv4("destination: default\ninterface: en0\n", "en0: flags=8863\n inet 169.254.1.2\n"), null);
  assert.equal(parseDarwinDefaultRouteIPv4("destination: default\n", "en0: flags=8863\n inet 192.168.5.8\n"), null);
});

test("public-data-only QA mode is GitHub-runner-only and excludes the permission-review CSV", () => {
  assert.equal(assertPublicDataOnlyQaRunner({}), false);
  assert.equal(assertPublicDataOnlyQaRunner({ ZEVUNIO_QA_PUBLIC_DATA_ONLY: "1", CI: "true", GITHUB_ACTIONS: "true" }), true);
  assert.throws(() => assertPublicDataOnlyQaRunner({ ZEVUNIO_QA_PUBLIC_DATA_ONLY: "1", CI: "true" }), /restricted to the GitHub Actions runner/);
  assert.equal(shouldExcludePermissionReviewDataset("supabase/reference-data/institutions.csv", true), true);
  assert.equal(shouldExcludePermissionReviewDataset("supabase/reference-data/wikidata-institutions-2026-12-15.csv", true), false);
  assert.equal(shouldExcludePermissionReviewDataset("supabase/reference-data/institutions.csv", false), false);
});
