import nextEnv from "@next/env";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { assertIsolatedQaEnvironment } from "./qa-isolated-env.mjs";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!apiUrl || !publishableKey) throw new Error("The isolated academic-catalog test credentials are incomplete.");

const credentials = JSON.parse(readFileSync(resolve(process.cwd(), ".local-test-credentials.json"), "utf8"));
const student = credentials.student_unverified;
if (!student?.email?.endsWith("@example.invalid") || typeof student.password !== "string") {
  throw new Error("A synthetic unverified student is required to test catalog access.");
}

const supabase = createClient(apiUrl, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});
const { error: authError } = await supabase.auth.signInWithPassword(student);
if (authError) throw new Error("The synthetic unverified student could not authenticate for academic-catalog tests.");

const { data: courses, error: courseError } = await supabase.from("academic_courses")
  .select("id,code,name,course_kind,education_level,discipline,minimum_duration_years,typical_duration_years,maximum_duration_years,requires_specialisation")
  .eq("is_active", true)
  .order("code");
if (courseError || !courses) throw new Error("The signed-in student could not read the academic course directory.");

const requiredCodes = [
  "btech", "be", "diploma-engineering", "mtech", "me", "bca", "mca", "bsc-computer-science",
  "bsc-information-technology", "bcom", "bcom-honours", "mcom", "bba", "bbm", "bms", "mba", "pgdm",
  "bsc", "bsc-honours", "bs", "bs-ms", "msc", "ba", "ba-honours", "ma", "bsw", "msw", "mbbs", "bds",
  "bams", "bhms", "bums", "bsms", "bsc-nursing", "gnm", "anm", "bpt", "bot", "bmlt", "bpharm",
  "dpharm", "pharmd", "mpharm", "llb", "ba-llb", "bba-llb", "bcom-llb", "llm", "barch", "bplan",
  "bdes", "mdes", "bfa", "mfa", "bftech", "bsc-agriculture", "bsc-horticulture",
  "btech-agricultural-engineering", "bvsc-ah", "bfsc", "bed", "med", "deled", "bvoc", "iti", "diploma",
  "bhm", "bhmct", "bsc-hospitality", "ca", "cma", "cs", "integrated-degree", "phd", "other-course",
  "stream-science", "stream-pcm", "stream-pcb", "stream-pcmb", "stream-mpc", "stream-bipc",
  "stream-commerce", "stream-mec", "stream-cec", "stream-arts", "stream-humanities", "stream-hec",
  "stream-vocational", "stream-other",
];
const availableCodes = new Set(courses.map((course) => course.code));
const missingCodes = requiredCodes.filter((code) => !availableCodes.has(code));
if (missingCodes.length > 0) throw new Error(`The course catalog is missing required codes: ${missingCodes.join(", ")}.`);

const invalidDurations = courses.filter((course) => course.minimum_duration_years !== null
  && (course.typical_duration_years === null || course.maximum_duration_years === null
    || course.minimum_duration_years > course.typical_duration_years
    || course.typical_duration_years > course.maximum_duration_years));
if (invalidDurations.length > 0) throw new Error("The catalog contains an invalid minimum/typical/maximum duration ordering.");

const streamCourses = courses.filter((course) => course.course_kind === "higher_secondary_stream");
if (streamCourses.length !== 14 || streamCourses.some((course) => course.education_level !== "higher_secondary")) {
  throw new Error("Higher-secondary streams must remain separated from higher-education course levels.");
}

const { data: branches, error: branchError } = await supabase.from("academic_branches")
  .select("id,course_id,name,discipline,college_id")
  .in("course_id", courses.map((course) => course.id))
  .is("college_id", null)
  .eq("is_active", true);
if (branchError || !branches) throw new Error("The signed-in student could not read general course specialisations.");

const missingSpecialisations = courses.filter((course) => course.requires_specialisation
  && !branches.some((branch) => branch.course_id === course.id));
if (missingSpecialisations.length > 0) {
  throw new Error(`Courses marked as requiring a specialisation have no general options: ${missingSpecialisations.map((course) => course.code).join(", ")}.`);
}

for (const code of ["btech", "be"]) {
  const course = courses.find((item) => item.code === code);
  const names = new Set(branches.filter((branch) => branch.course_id === course?.id).map((branch) => branch.name));
  for (const expected of ["Computer Engineering", "Computer Science and Engineering", "Information Technology", "Artificial Intelligence and Machine Learning", "Other"]) {
    if (!names.has(expected)) throw new Error(`${code} is missing the expected specialisation ${expected}.`);
  }
}

const courseCountsByDiscipline = new Set(courses.map((course) => course.discipline));
for (const discipline of ["engineering", "computer_applications", "commerce", "management", "science", "arts", "medicine", "pharmacy", "law", "design", "agriculture", "education", "hospitality", "professional"]) {
  if (!courseCountsByDiscipline.has(discipline)) throw new Error(`The general academic catalog is missing discipline ${discipline}.`);
}

process.stdout.write(JSON.stringify({
  status: "passed",
  activeCourseCount: courses.length,
  requiredCodes: requiredCodes.length,
  higherSecondaryStreams: streamCourses.length,
  generalSpecialisationCount: branches.length,
  coursesRequiringSpecialisation: courses.filter((course) => course.requires_specialisation).length,
  disciplines: [...courseCountsByDiscipline].sort(),
  authenticatedRole: "unverified synthetic student",
}, null, 2) + "\n");
