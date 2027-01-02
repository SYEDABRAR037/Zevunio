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
function safeLocation(test, error) {
  const location = error?.location ?? test.location;
  const file = location?.file;
  if (typeof file !== "string") return {};
  const root = resolve(process.cwd());
  const rel = relative(root, resolve(file)).split(sep).join("/");
  if (!/^tests\/e2e\/[A-Za-z0-9_./-]+\.(?:spec|test)\.[cm]?[jt]sx?$/.test(rel) || rel.includes("..")) return {};
  const line = Number(location?.line);
  return { source: rel, ...(Number.isInteger(line) && line > 0 ? { line } : {}) };
}
export function safeFailureDetail(error) {
  const message = typeof error?.message === "string" ? error.message : "";
  const axe = message.match(/ZEVUNIO_A11Y_DIAGNOSTIC\s+([^\r\n]+)/);
  if (axe) {
    const rows = axe[1].split(",").slice(0, 12).flatMap((value) => {
      const [route, id, impact] = value.split("|");
      if (!/^\/[A-Za-z0-9/._\-[\]]{1,120}$/.test(route ?? "")
        || !/^[a-z][a-z0-9-]{1,79}$/.test(id ?? "")
        || !["critical", "serious", "moderate", "minor", "unknown"].includes(impact ?? "")) return [];
      return [`${route} ${id} ${impact}`];
    });
    if (rows.length) return `Axe ${rows.join("; ")}`;
  }
  const detail = message.split(/\r?\n/).flatMap((line) => {
    const match = line.trim().match(/^(Expected|Received):\s*(\d{1,8}|true|false|null|undefined|approved|pending|rejected|expired|revoked|incomplete|complete|accepted|delivered|published|cancelled|draft|open|closed)\s*$/i);
    return match ? [`${match[1]}: ${match[2]}`] : [];
  });
  if (detail.length) return detail.slice(0, 2).join("; ");
  const timeout = message.match(/Timeout\s+(\d+)\s*ms exceeded/i);
  return timeout ? `Timeout ${timeout[1]} ms` : undefined;
}
export default class ZevunioSafeQaReporter {
  constructor() { this.discovered = 0; this.results = []; }
  onBegin(_config, suite) { this.discovered = suite.allTests().length; }
  onTestEnd(test, result) {
    const state = result.status === "passed" ? "passed" : result.status === "skipped" ? "skipped" : "failed";
    const error = result.error ?? result.errors?.[0];
    const row = { status: state, title: test.title, ...safeLocation(test, error) };
    for (const annotation of test.annotations ?? []) {
      if (annotation.type === "zevunio-route" && typeof annotation.description === "string") row.route = annotation.description;
      if (annotation.type === "zevunio-expected-page-state" && typeof annotation.description === "string") row.expectedState = annotation.description;
      if (annotation.type === "zevunio-actual-page-state" && typeof annotation.description === "string") row.actualState = annotation.description;
    }
    if (state === "failed") {
      row.category = categoryFor(error);
      const detail = safeFailureDetail(error);
      if (detail) row.detail = detail;
    }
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
