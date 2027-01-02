import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import ts from "typescript";

const root = resolve(new URL("..", import.meta.url).pathname);
const require = createRequire(import.meta.url);
function load(relative, mocks = {}) {
  const file = resolve(root, relative.endsWith(".ts") ? relative : `${relative}.ts`);
  const source = readFileSync(file, "utf8");
  const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
  const current = { exports: {} };
  const localRequire = (name) => {
    if (name in mocks) return mocks[name];
    if (name.startsWith(".")) return load(resolve(dirname(file), name).replace(`${root}/`, ""), mocks);
    return require(name);
  };
  new Function("require", "module", "exports", "process", js)(localRequire, current, current.exports, process);
  return current.exports;
}

test("verified administrator assurance requires the aal2 claim", () => {
  const assurance = load("src/features/auth/server/admin-assurance");
  assert.equal(assurance.administratorMfaSatisfied({ aal: "aal2" }), true);
  assert.equal(assurance.administratorMfaSatisfied({ aal: "aal1", role: "administrator" }), false);
  assert.equal(assurance.administratorMfaSatisfied({ aal: "aal2", sub: "synthetic" }), true);
  assert.equal(assurance.administratorMfaEnforcementEnabled({ ZEVUNIO_ADMIN_MFA_ENFORCED: "true" }), true);
  assert.equal(assurance.administratorMfaEnforcementEnabled({ ZEVUNIO_ADMIN_MFA_ENFORCED: "yes" }), false);
});

test("administrator pages and server actions redirect aal1 sessions to MFA setup only after live role checks", async () => {
  let claims = { sub: "synthetic-admin", aal: "aal1" };
  let role = "administrator";
  const supabase = {
    auth: { async getClaims() { return { data: { claims }, error: null }; } },
    from() { return { select() { return { eq() { return Promise.resolve({ data: role ? [{ role }] : [], error: null }); } }; } }; },
    rpc: async () => ({ data: [], error: null }),
  };
  const navigation = { redirect(destination) { const error = new Error(`redirect:${destination}`); error.destination = destination; throw error; } };
  const access = load("src/features/auth/server/access", {
    "next/navigation": navigation,
    "@/lib/supabase/server": { createSupabaseServerClient: async () => supabase },
  });
  const old = process.env.ZEVUNIO_ADMIN_MFA_ENFORCED;
  process.env.ZEVUNIO_ADMIN_MFA_ENFORCED = "true";
  try {
    await assert.rejects(access.requireAdministrator("/admin"), (error) => error.destination === "/admin/security/mfa");
    role = null;
    await assert.rejects(access.requireAdministrator("/admin"), (error) => error.destination === "/dashboard");
    role = "administrator";
    claims = { sub: "synthetic-admin", aal: "aal2" };
    assert.equal((await access.requireAdministrator("/admin")).userId, "synthetic-admin");
  } finally {
    if (old === undefined) delete process.env.ZEVUNIO_ADMIN_MFA_ENFORCED;
    else process.env.ZEVUNIO_ADMIN_MFA_ENFORCED = old;
  }
});
