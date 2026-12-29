import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!apiUrl) throw new Error("The local Supabase URL must be configured in the ignored environment file.");
const localUrl = new URL(apiUrl);
let expectedApiPort = "54321";
if (process.env.ZEVUNIO_QA_MODE === "1") {
  const { QA_PORTS, assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
  expectedApiPort = String(QA_PORTS.api);
  assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
}
if (localUrl.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(localUrl.hostname) || localUrl.port !== expectedApiPort) {
  throw new Error("Refusing to seed opportunities outside the loopback Supabase development stack.");
}

function runLocalSql(sql) {
  try {
    return execFileSync("docker", [
      "exec", "-i", process.env.ZEVUNIO_LOCAL_DB_CONTAINER ?? "supabase_db_Zevunio", "psql", "-U", "postgres", "-d", "postgres",
      "-v", "ON_ERROR_STOP=1", "-Atq", "-f", "-",
    ], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  } catch (error) {
    const detail = error && typeof error === "object" && "stderr" in error ? String(error.stderr ?? "").trim() : "";
    throw new Error(detail || "The local synthetic SQL operation failed.");
  }
}

const fixturePreflight = runLocalSql(`select concat_ws('|',
  ((select display_name='Fictional Student One' from public.profiles where user_id='10000000-0000-4000-8000-000000000001') is true),
  ((select display_name='Fictional Organiser One' from public.profiles where user_id='10000000-0000-4000-8000-000000000004') is true),
  ((select name='Fictional Student Events Collective' from public.organisations where id='30000000-0000-4000-8000-000000000001') is true),
  ((select status='approved' and expires_at>statement_timestamp() from public.organiser_verifications where organisation_id='30000000-0000-4000-8000-000000000001') is true),
  exists(select 1 from public.colleges where id='20000000-0000-4000-8000-000000000001'),
  exists(select 1 from public.academic_branches where id='21000000-0000-4000-8000-000000000001'),
  exists(select 1 from public.academic_courses where code='btech'));`);
if (fixturePreflight !== "t|t|t|t|t|t|t") {
  throw new Error("Expected clearly synthetic local seed fixtures are unavailable or no longer approved. No account or opportunity data was changed.");
}

const lookup = JSON.parse(runLocalSql(`select json_build_object(
  'categories',(select json_agg(row_to_json(x)) from (select id,slug,name,sort_order from public.categories where is_active order by sort_order) x),
  'types',(select json_agg(row_to_json(x)) from (select id,slug,name,category_id from public.opportunity_types where is_active order by sort_order) x),
  'interests',(select json_agg(row_to_json(x)) from (select id,slug,name from public.interests where is_active) x),
  'skills',(select json_agg(row_to_json(x)) from (select id,name from public.skills where is_active) x),
  'college',(select row_to_json(x) from (select id,name from public.colleges where id='20000000-0000-4000-8000-000000000001') x),
  'branch',(select row_to_json(x) from (select id,name from public.academic_branches where id='21000000-0000-4000-8000-000000000001') x),
  'courses',(select json_agg(row_to_json(x)) from (select id,code,course_kind from public.academic_courses where code='btech' limit 1) x)
)::text;`));
const categoriesResult = { data: lookup.categories ?? [], error: null };
const typesResult = { data: lookup.types ?? [], error: null };
const interestsResult = { data: lookup.interests ?? [], error: null };
const skillsResult = { data: lookup.skills ?? [], error: null };
const collegesResult = { data: lookup.college, error: null };
const branchesResult = { data: lookup.branch, error: null };
const coursesResult = { data: lookup.courses ?? [], error: null };
const syntheticAccountIds = {
  student: "10000000-0000-4000-8000-000000000001",
  organiser: "10000000-0000-4000-8000-000000000004",
  moderator: "10000000-0000-4000-8000-000000000006",
  organisation: "30000000-0000-4000-8000-000000000001",
};

function deterministicUuid(label) {
  const hex = createHash("sha256").update(`zevunio-local-synthetic-opportunity:${label}`).digest("hex").slice(0, 32).split("");
  hex[12] = "4";
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join("");
  return `${value.slice(0,8)}-${value.slice(8,12)}-${value.slice(12,16)}-${value.slice(16,20)}-${value.slice(20)}`;
}

function assertSuccess(result, label) {
  if (result.error) throw new Error(`${label} failed. Check the local migration state and synthetic fixtures.`);
}

for (const result of [categoriesResult, typesResult, interestsResult, skillsResult]) assertSuccess(result, "Opportunity taxonomy lookup");

const types = new Map((typesResult.data ?? []).map((entry) => [entry.slug, entry]));
const interests = new Map((interestsResult.data ?? []).map((entry) => [entry.slug, entry.id]));
const skills = new Map((skillsResult.data ?? []).map((entry) => [entry.name.toLowerCase(), entry.id]));
const typeOrder = [
  "hackathons", "ideathons", "coding-competitions", "technical-college-fests", "cultural-college-fests",
  "internships", "workshops", "bootcamps", "scholarships", "fellowships", "seminars", "conferences",
  "research-opportunities", "entrepreneurship-events", "case-competitions", "robotics-competitions",
  "sports-events", "gaming-esports-tournaments", "networking-events", "volunteering-opportunities",
  "career-development", "other-opportunities",
];
if (typeOrder.some((slug) => !types.has(slug))) throw new Error("The active opportunity-type catalog is incomplete. No synthetic listings were written.");

const states = ["Karnataka", "Maharashtra", "Tamil Nadu", "Telangana", "Delhi", "Kerala", "Gujarat", "Rajasthan", "West Bengal", "Assam", "Odisha", "Punjab", "Uttar Pradesh", "Andhra Pradesh", "Goa", "Haryana", "Himachal Pradesh", "Jharkhand", "Chhattisgarh", "Bihar", "Uttarakhand", "Tripura", "Meghalaya", "Sikkim", "Mizoram", "Manipur", "Nagaland", "Arunachal Pradesh", "Madhya Pradesh", "Jammu and Kashmir", "Ladakh", "Chandigarh", "Puducherry"];
const cities = ["Bengaluru", "Pune", "Chennai", "Hyderabad", "New Delhi", "Kochi", "Ahmedabad", "Jaipur", "Kolkata", "Guwahati"];
const titles = [
  "Student Innovation Sprint", "Campus Ideas Weekend", "Open Coding Challenge", "Technical Showcase", "Creative Culture Week",
  "Early Career Internship Lab", "Hands-on Product Workshop", "Cloud Skills Bootcamp", "Learning Access Scholarship", "Student Research Fellowship",
  "Emerging Science Seminar", "Interdisciplinary Student Conference", "Research Methods Sprint", "Founder Practice Day", "Business Case Challenge",
  "Robotics Build Jam", "Regional Sports Meet", "Student Esports Cup", "Campus Connections Forum", "Community Service Week",
  "Career Readiness Studio", "Responsible AI Mini-Challenge", "Sustainable Cities Ideathon", "Data Storytelling Contest", "Design for Inclusion Jam",
  "Young Researchers Roundtable", "Student Venture Pitch Lab", "Digital Safety Workshop", "Green Technology Challenge", "Finance Basics Seminar",
  "Creative Writing Gathering", "Public Health Learning Forum", "Rural Innovation Challenge", "Women in Technology Meetup", "Open Learning Conference",
  "Mobile App Sprint", "Business Analytics Case Day", "Climate Action Workshop", "College Sports Leadership Camp", "Student Volunteer Assembly",
  "Fictional Closed Opportunity One", "Fictional Closed Opportunity Two", "Fictional Closed Opportunity Three", "Fictional Draft Listing", "Fictional Rejected Listing",
  "Fictional Moderated Student Listing", "Fictional Pending Student Submission One", "Fictional Pending Student Submission Two", "Fictional Pending Student Submission Three", "Fictional Pending Student Submission Four",
];
const now = Date.now();
const days = (count) => new Date(now + count * 86_400_000).toISOString();
const allRows = [];
const interestRows = [];
const skillRows = [];
const eligibilityGroups = [];
const eligibilityValues = [];
const submissionRows = [];

for (let index = 0; index < 50; index += 1) {
  const typeSlug = typeOrder[index % typeOrder.length];
  const type = types.get(typeSlug);
  const category = categoriesResult.data?.find((entry) => entry.id === type.category_id);
  if (!category) throw new Error("An opportunity type references an unavailable category.");
  const isStudentSubmission = index >= 45;
  const isPending = index >= 46;
  const isCancelled = index === 41 || index === 42;
  const isExpiredPublished = index >= 38 && index <= 40;
  const isDraft = index === 43;
  const isRejected = index === 44;
  const isStudentPublished = index === 45;
  const status = isPending ? "pending_review" : isCancelled ? "cancelled" : isDraft ? "draft" : isRejected ? "rejected" : "published";
  const id = deterministicUuid(`row:${index + 1}`);
  const state = states[index % states.length];
  const city = cities[index % cities.length];
  const format = ["online", "offline", "hybrid"][index % 3];
  const deadline = isExpiredPublished ? days(-1) : days(index === 0 ? 3 : 18 + index);
  const startsAt = isExpiredPublished ? days(-12) : days(10 + index);
  const endsAt = isExpiredPublished ? days(-11) : days(11 + index);
  const registrationOpensAt = !isPending && index % 11 === 1 ? days(3) : null;
  const participationMode = index % 4 === 0 ? "team" : index % 4 === 1 ? "either" : "individual";
  const studentSubmission = isStudentSubmission || isStudentPublished;
  const organizationId = studentSubmission ? null : syntheticAccountIds.organisation;
  const sourceUrl = `https://zevunio-demo-${index + 1}.example.invalid/opportunities/${index + 1}`;
  const registrationUrl = `https://zevunio-registration-${index + 1}.example.invalid/register`;

  allRows.push({
    id,
    title: `[SYNTHETIC DEMO] ${titles[index]}`,
    description: `Fictional local demonstration listing ${index + 1}. This opportunity, its host and registration page are synthetic and do not represent a real event, endorsement or registration. Use it only to test Zevunio discovery and review.`,
    organisation_id: organizationId,
    category_id: category.id,
    opportunity_type_id: type.id,
    created_by: studentSubmission ? syntheticAccountIds.student : syntheticAccountIds.organiser,
    status,
    eligibility_mode: index < 8 ? "restricted" : "unrestricted",
    participation_format: format,
    country_code: "IN",
    state,
    district: `${city} District`,
    city,
    venue: format === "online" ? null : `Synthetic demo venue ${index + 1}`,
    host_name: studentSubmission ? `Fictional student-submitted host ${index + 1}` : null,
    host_institution_id: index % 5 === 0 ? collegesResult.data.id : null,
    starts_at: startsAt,
    ends_at: endsAt,
    registration_opens_at: registrationOpensAt,
    registration_deadline: deadline,
    registration_url: registrationUrl,
    official_url: sourceUrl,
    source_url: studentSubmission ? sourceUrl : null,
    registration_fee: index % 4 === 0 ? 250 + index * 10 : 0,
    currency_code: "INR",
    prize_information: index % 4 === 0 ? "Fictional demo benefits for interface testing only." : null,
    participation_mode: participationMode,
    minimum_team_size: participationMode === "individual" ? null : 2,
    maximum_team_size: participationMode === "individual" ? null : 5,
    published_at: status === "published" ? days(-2 - index) : null,
  });

  const preferredInterestSlug = ["software-development", "startups", "sports-fitness", "science-research", "design-and-visual-creativity"][index % 5];
  if (interests.has(preferredInterestSlug)) interestRows.push({ opportunity_id: id, interest_id: interests.get(preferredInterestSlug) });
  const preferredSkill = ["python", "communication", "leadership", "research"][index % 4];
  if (skills.has(preferredSkill)) skillRows.push({ opportunity_id: id, skill_id: skills.get(preferredSkill) });

  if (index < 8) {
    const groupId = deterministicUuid(`eligibility-group:${index + 1}`);
    let criterion;
    let values;
    if (index === 0) { criterion = "college"; values = { college_id: collegesResult.data.id }; }
    else if (index === 1) { criterion = "branch"; values = { branch_id: branchesResult.data.id }; }
    else if (index === 2) { criterion = "academic_year"; values = { academic_year: 3, education_level: "undergraduate" }; }
    else if (index === 3) { criterion = "education_level"; values = { education_level: "higher_secondary" }; }
    else if (index === 4) { criterion = "course"; values = { course_id: coursesResult.data[0].id }; }
    else if (index === 5) { criterion = "graduation_year"; values = { graduation_year: 2028 }; }
    else if (index === 6) { criterion = "state"; values = { state: state }; }
    else { criterion = "custom"; values = null; }
    eligibilityGroups.push({ id: groupId, opportunity_id: id, criterion, operator: "include", description: criterion === "custom" ? "Fictional demo self-check requirement. Confirm the host's rules before registering." : null });
    if (values) eligibilityValues.push({ id: deterministicUuid(`eligibility-value:${index + 1}`), group_id: groupId, opportunity_id: id, ...values });
  }

  if (isPending || isStudentPublished) {
    submissionRows.push({
      id: deterministicUuid(`submission:${index + 1}`),
      opportunity_id: id,
      submitter_id: syntheticAccountIds.student,
      status: isStudentPublished ? "published" : "pending_review",
      reviewed_by: isStudentPublished ? syntheticAccountIds.moderator : null,
      reviewed_at: isStudentPublished ? days(-1) : null,
      moderation_note: null,
    });
  }
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function insertStatement(table, columns, rows, conflictTarget, updateColumns = []) {
  const tuples = rows.map((row) => `(${columns.map((column) => sqlLiteral(row[column])).join(",")})`).join(",\n");
  const conflict = updateColumns.length
    ? `do update set ${updateColumns.map((column) => `${column}=excluded.${column}`).join(",")}`
    : "do nothing";
  return `insert into public.${table}(${columns.join(",")}) values ${tuples} on conflict (${conflictTarget}) ${conflict};`;
}

const fixtureIds = allRows.map((row) => row.id);
const collision = runLocalSql(`select exists(select 1 from public.opportunities where id=any(array[${fixtureIds.map(sqlLiteral).join(",")}]::uuid[])
  and title not like '[SYNTHETIC DEMO] %');`);
if (collision !== "f") {
  throw new Error("A deterministic synthetic fixture ID is already used by a non-demo listing. No rows were changed.");
}

const opportunityColumns = ["id", "title", "description", "organisation_id", "category_id", "opportunity_type_id", "created_by", "status", "eligibility_mode", "participation_format", "country_code", "state", "district", "city", "venue", "host_name", "host_institution_id", "starts_at", "ends_at", "registration_opens_at", "registration_deadline", "registration_url", "official_url", "source_url", "registration_fee", "currency_code", "prize_information", "participation_mode", "minimum_team_size", "maximum_team_size", "published_at"];
const eligibilityColumns = ["id", "group_id", "opportunity_id", "college_id", "branch_id", "academic_year", "education_level", "country_code", "state", "course_id", "stream_course_id", "stream", "graduation_year"];
const statements = [
  insertStatement("opportunities", opportunityColumns, allRows, "id", opportunityColumns.filter((column) => column !== "id")),
  insertStatement("opportunity_eligibility_groups", ["id", "opportunity_id", "criterion", "operator", "description"], eligibilityGroups, "id", ["criterion", "operator", "description"]),
  insertStatement("opportunity_eligibility", eligibilityColumns, eligibilityValues, "id", eligibilityColumns.filter((column) => column !== "id")),
  insertStatement("opportunity_interests", ["opportunity_id", "interest_id"], interestRows, "opportunity_id,interest_id"),
  insertStatement("opportunity_skills", ["opportunity_id", "skill_id"], skillRows, "opportunity_id,skill_id"),
  insertStatement("opportunity_submissions", ["id", "opportunity_id", "submitter_id", "status", "reviewed_by", "reviewed_at", "moderation_note"], submissionRows, "opportunity_id", ["status", "reviewed_by", "reviewed_at", "moderation_note"]),
].filter((statement) => !statement.includes("values  on conflict"));
const count = runLocalSql(`begin;\n${statements.join("\n")}\ncommit;\nselect count(*) from public.opportunities where id=any(array[${fixtureIds.map(sqlLiteral).join(",")}]::uuid[]);`);
if (count !== "50") throw new Error("The synthetic local listing count could not be verified after import.");
console.log("Seeded 50 idempotent, explicitly fictional opportunity fixtures into the loopback Supabase database.");
