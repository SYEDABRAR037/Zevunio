import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

const qaProjectRoot = resolve(process.cwd(), ".qa/phase-4.1-isolated/project");
const parseEnv = (source) => Object.fromEntries(source.split(/\r?\n/).filter((line) => line && !line.startsWith("#")).map((line) => {
  const delimiter = line.indexOf("=");
  return [line.slice(0, delimiter), line.slice(delimiter + 1).replace(/^"|"$/g, "")];
}));
const env = { ...process.env, ...parseEnv(readFileSync(resolve(qaProjectRoot, ".env.local"), "utf8")) };
assertIsolatedQaEnvironment({ projectRoot: qaProjectRoot, requireServices: true, env });

const credentials = JSON.parse(readFileSync(resolve(qaProjectRoot, ".local-test-credentials.json"), "utf8"));
const student = credentials.student_unverified;
assert.ok(student?.email?.endsWith("@example.invalid") && student.password, "Synthetic student credentials are required.");
const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const searches = [
  ["Army Institute of Technology", "Army Institute of Technology"],
  ["AIT", "Army Institute of Technology"],
  ["Pune", "Army Institute of Technology"],
  ["IIT Bombay", "Indian Institute of Technology Bombay"],
  ["IIT Madras", "Indian Institute of Technology Madras"],
  ["IIT Hyderabad", "Indian Institute of Technology Hyderabad"],
  ["Delhi University", "University of Delhi"],
  ["VIT", "Vellore Institute of Technology"],
  ["Anna University", "Anna University"],
  ["Andhra University", "Andhra University"],
  ["JNTU Hyderabad", "Jawaharlal Nehru Technological University"],
  ["JNTU Anantapur", "Jawaharlal Nehru Technological University"],
  ...Array.from({ length: 5 }, () => ["Pune", "Army Institute of Technology"]),
];

try {
  const { error: loginError } = await client.auth.signInWithPassword({ email: student.email, password: student.password });
  assert.ifError(loginError);
  const timings = [];
  for (const [query, expectedName] of searches) {
    const started = performance.now();
    const { data, error } = await client.rpc("search_colleges", { p_query: query, p_limit: 12, p_offset: 0 });
    timings.push(performance.now() - started);
    assert.ifError(error);
    assert.ok(Array.isArray(data), `Search ${query} did not return a bounded list.`);
    assert.ok(data.some((row) => String(row.name).toLowerCase().includes(expectedName.toLowerCase())), `Expected institution missing for ${query}.`);
  }
  const sorted = [...timings].sort((a, b) => a - b);
  const percentile = (fraction) => sorted[Math.ceil(sorted.length * fraction) - 1];
  console.log(`Institution directory PostgREST checks passed ${timings.length}/${timings.length}. p50 ${percentile(0.5).toFixed(1)} ms, p95 ${percentile(0.95).toFixed(1)} ms, max ${sorted.at(-1).toFixed(1)} ms.`);
} finally {
  await client.auth.signOut();
}
