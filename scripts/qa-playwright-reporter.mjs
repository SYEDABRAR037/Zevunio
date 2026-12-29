import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { sanitizePlaywrightReport } from "./qa-diagnostics.mjs";

function categoryFor(error) {
  const name = typeof error?.name === "string" ? error.name : "";
  const message = typeof error?.message === "string" ? error.message : "";
  if (name === "TimeoutError" || /timed? out|timeout/i.test(message)) return "timeout";
  if (/net::ERR_[A-Z_]+|navigation.*failed|failed to navigate/i.test(message)) return "navigation_error";
  if (name === "AssertionError" || /expect\(/.test(message)) return "assertion_mismatch";
  return "test_failure";
}
function safeLocation(test) {
  const file = test.location?.file;
  if (typeof file !== "string") return {};
  const root = resolve(process.cwd());
  const rel = relative(root, resolve(file)).split(sep).join("/");
  if (!/^tests\/e2e\/[A-Za-z0-9_./-]+\.(?:spec|test)\.[cm]?[jt]sx?$/.test(rel) || rel.includes("..")) return {};
  const line = Number(test.location?.line);
  return { source: rel, ...(Number.isInteger(line) && line > 0 ? { line } : {}) };
}
export default class ZevunioSafeQaReporter {
  constructor() { this.discovered = 0; this.results = []; }
  onBegin(_config, suite) { this.discovered = suite.allTests().length; }
  onTestEnd(test, result) {
    const state = result.status === "passed" ? "passed" : result.status === "skipped" ? "skipped" : "failed";
    const row = { status: state, title: test.title, ...safeLocation(test) };
    if (state === "failed") row.category = categoryFor(result.error ?? result.errors?.[0]);
    this.results.push(row);
  }
  onEnd() {
    const passed = this.results.filter((row) => row.status === "passed").length;
    const failed = this.results.filter((row) => row.status === "failed").length;
    const skipped = this.results.filter((row) => row.status === "skipped").length;
    const report = sanitizePlaywrightReport({ discoveredTests: this.discovered, passedTests: passed, failedTests: failed, skippedTests: skipped, notStartedTests: Math.max(0, this.discovered - this.results.length), tests: this.results });
    const target = process.env.ZEVUNIO_QA_PLAYWRIGHT_REPORT;
    if (!target || !report) return;
    const root = resolve(process.cwd(), ".qa");
    const path = resolve(target);
    if (!path.startsWith(root + sep) || path === root) return;
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
    chmodSync(path, 0o600);
  }
}
