import assert from "node:assert/strict";
import test from "node:test";
import { isUploadOriginAccepted, parseAuthorizationHeader } from "../src/lib/supabase/request-auth-header.mjs";

const appOrigin = "http://127.0.0.1:3300";

test("only a missing Authorization header is classified as absent", () => {
  assert.deepEqual(parseAuthorizationHeader(null), { kind: "absent" });
  for (const value of ["", "Bearer", "Bearer ", "Basic abc", "Bearer token with spaces", "Bearer abc\nxyz"]) {
    assert.deepEqual(parseAuthorizationHeader(value), { kind: "invalid" }, `header ${JSON.stringify(value)} is invalid`);
  }
});

test("well-formed bearer headers accept the HTTP bearer token character set and scheme casing", () => {
  assert.deepEqual(parseAuthorizationHeader("Bearer eyJhbGciOi.test_token-~"), {
    kind: "bearer",
    token: "eyJhbGciOi.test_token-~",
  });
  assert.deepEqual(parseAuthorizationHeader("bEaReR ab+c/def=="), { kind: "bearer", token: "ab+c/def==" });
});

test("cookie-authenticated upload requests require an exact configured Origin", () => {
  assert.equal(isUploadOriginAccepted({ authorizationHeader: null, configuredOrigin: appOrigin, requestOrigin: appOrigin }), true);
  assert.equal(isUploadOriginAccepted({ authorizationHeader: null, configuredOrigin: appOrigin, requestOrigin: "https://attacker.example" }), false);
  assert.equal(isUploadOriginAccepted({ authorizationHeader: null, configuredOrigin: appOrigin, requestOrigin: null }), false);
  assert.equal(isUploadOriginAccepted({ authorizationHeader: null, configuredOrigin: undefined, requestOrigin: appOrigin }), false);
});

test("empty or malformed Authorization headers cannot bypass the cookie Origin check", () => {
  for (const authorizationHeader of ["", "Bearer", "Basic abc"]) {
    assert.equal(isUploadOriginAccepted({ authorizationHeader, configuredOrigin: appOrigin, requestOrigin: "https://attacker.example" }), false);
    assert.equal(isUploadOriginAccepted({ authorizationHeader, configuredOrigin: appOrigin, requestOrigin: null }), false);
    // A trusted Origin only clears the origin check. request-auth still rejects
    // the malformed Authorization header instead of falling back to cookies.
    assert.equal(isUploadOriginAccepted({ authorizationHeader, configuredOrigin: appOrigin, requestOrigin: appOrigin }), true);
    assert.equal(parseAuthorizationHeader(authorizationHeader).kind, "invalid");
  }
});

test("well-formed bearer requests may proceed without Origin but still require later token validation", () => {
  const authorizationHeader = "Bearer syntactically-valid-but-not-authenticated";
  assert.equal(isUploadOriginAccepted({ authorizationHeader, configuredOrigin: appOrigin, requestOrigin: null }), true);
  assert.equal(parseAuthorizationHeader(authorizationHeader).kind, "bearer");
});
