import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const fileArgumentIndex = process.argv.indexOf("--file");
const csvPath = fileArgumentIndex >= 0 && process.argv[fileArgumentIndex + 1]
  ? resolve(process.cwd(), process.argv[fileArgumentIndex + 1])
  : resolve(process.cwd(), "supabase/reference-data/wikidata-institutions-2026-12-15.csv");
if (process.env.ZEVUNIO_QA_MODE === "1") {
  const { assertIsolatedQaEnvironment } = await import("./qa-isolated-env.mjs");
  assertIsolatedQaEnvironment({ projectRoot: process.cwd(), requireServices: true });
}
const fields = [
  "official_name", "aishe_code", "source_system", "source_institution_id", "institution_type", "ownership_type",
  "state", "district", "city", "website_url", "affiliating_university_name", "aliases", "source_name",
  "source_references", "source_updated_at", "source_checked_at", "source_license_status",
];
const wikidataFields = ["wikidata_qid", "official_name", "institution_type", "location_label", "parent_location_label", "state", "source_website_candidate", "aliases"];
const indianStatesAndTerritories = new Set([
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
]);

function parseCsv(input) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        value += character;
      }
    } else if (character === '"') {
      if (value.length) throw new Error("A quoted CSV value must start at the beginning of a field.");
      quoted = true;
    } else if (character === ",") {
      row.push(value);
      value = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(value);
      if (row.some((item) => item.length > 0)) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("The CSV ends inside a quoted field.");
  if (value.length || row.length) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function normalize(value) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-IN").replace(/\s+/g, " ");
}

function readAndValidate() {
  const parsed = parseCsv(readFileSync(csvPath, "utf8"));
  const [header, ...data] = parsed;
  if (!header || header.join(",") !== fields.join(",")) throw new Error("CSV headers do not match the documented import format.");
  const records = data.map((values, index) => {
    if (values.length !== fields.length) throw new Error(`Row ${index + 2} has ${values.length} fields, expected ${fields.length}.`);
    return Object.fromEntries(fields.map((field, fieldIndex) => [field, values[fieldIndex].trim()]));
  });
  if (!records.length) throw new Error("The directory CSV has no records.");

  const names = new Set();
  const aisheCodes = new Set();
  const aliases = new Set();
  for (const [index, record] of records.entries()) {
    const line = index + 2;
    if (record.official_name.length < 2 || record.official_name.length > 200) throw new Error(`Row ${line} has an invalid institution name.`);
    if (!indianStatesAndTerritories.has(record.state)) throw new Error(`Row ${line} has an unrecognised Indian state or union territory.`);
    if (!record.city || !record.district) throw new Error(`Row ${line} needs a city and district.`);
    if (!isHttpsUrl(record.website_url)) throw new Error(`Row ${line} needs an official HTTPS website URL.`);
    if (!record.source_name || !record.source_checked_at || !record.source_license_status) throw new Error(`Row ${line} is missing source provenance or license review metadata.`);
    if (record.source_updated_at && !/^\d{4}-\d{2}-\d{2}$/.test(record.source_updated_at)) throw new Error(`Row ${line} has an invalid source-update date.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.source_checked_at)) throw new Error(`Row ${line} has an invalid source-check date.`);
    if (record.aishe_code && !/^[CUS]-[A-Z0-9-]{2,30}$/.test(record.aishe_code)) throw new Error(`Row ${line} has an invalid AISHE code.`);
    if (record.source_institution_id && (!record.source_system || record.source_institution_id.length > 100)) throw new Error(`Row ${line} has an incomplete source-system identifier.`);
    if (record.institution_type && !["college", "university", "institute", "standalone", "other"].includes(record.institution_type)) throw new Error(`Row ${line} has an invalid institution type.`);
    if (record.ownership_type && !["government", "private", "aided", "other"].includes(record.ownership_type)) throw new Error(`Row ${line} has an invalid ownership type.`);
    const nameKey = `${normalize(record.official_name)}|${normalize(record.city)}|${normalize(record.state)}`;
    if (names.has(nameKey)) throw new Error(`Row ${line} duplicates an institution name and location in the CSV.`);
    names.add(nameKey);
    if (record.aishe_code) {
      if (aisheCodes.has(record.aishe_code)) throw new Error(`Row ${line} duplicates an AISHE code in the CSV.`);
      aisheCodes.add(record.aishe_code);
    }
    const references = record.source_references.split("|").filter(Boolean);
    if (!references.length || references.length > 5 || references.some((source) => !isHttpsUrl(source))) throw new Error(`Row ${line} needs one to five HTTPS source references.`);
    for (const alias of record.aliases.split("|").filter(Boolean)) {
      if (alias.length < 2 || alias.length > 120) throw new Error(`Row ${line} has an invalid alias.`);
      const aliasKey = normalize(alias);
      if (aliases.has(aliasKey)) throw new Error(`Row ${line} duplicates a verified alias in the CSV.`);
      aliases.add(aliasKey);
    }
  }
  return records;
}

function readWikidataAndValidate() {
  const parsed = parseCsv(readFileSync(csvPath, "utf8"));
  const [header, ...data] = parsed;
  if (!header || header.join(",") !== wikidataFields.join(",")) throw new Error("Wikidata CSV headers do not match the documented import format.");
  if (!data.length) throw new Error("The Wikidata directory CSV has no records.");
  const records = data.map((values, index) => {
    if (values.length !== wikidataFields.length) throw new Error(`Row ${index + 2} has ${values.length} fields, expected ${wikidataFields.length}.`);
    return Object.fromEntries(wikidataFields.map((field, fieldIndex) => [field, values[fieldIndex].trim()]));
  });
  const qids = new Set();
  const duplicateNames = new Set();
  for (const [index, record] of records.entries()) {
    const line = index + 2;
    if (!/^Q[1-9][0-9]*$/.test(record.wikidata_qid)) throw new Error(`Row ${line} has an invalid Wikidata item identifier.`);
    if (qids.has(record.wikidata_qid)) throw new Error(`Row ${line} duplicates Wikidata item ${record.wikidata_qid}.`);
    qids.add(record.wikidata_qid);
    if (record.official_name.length < 2 || record.official_name.length > 200) throw new Error(`Row ${line} has an invalid institution name.`);
    if (!["college", "university", "institute", "school", "junior_college", "other"].includes(record.institution_type)) throw new Error(`Row ${line} has an invalid institution type.`);
    if (record.location_label.length > 200 || record.parent_location_label.length > 200) throw new Error(`Row ${line} has an invalid location label.`);
    if (record.state && !indianStatesAndTerritories.has(record.state)) throw new Error(`Row ${line} has an unrecognised Indian state or union territory.`);
    if (record.source_website_candidate && !/^https?:\/\/[^\s]+$/i.test(record.source_website_candidate)) throw new Error(`Row ${line} has an invalid website candidate.`);
    const nameKey = `${normalize(record.official_name)}|${normalize(record.location_label)}|${normalize(record.parent_location_label)}`;
    if (duplicateNames.has(nameKey)) record.possibleDuplicate = true;
    duplicateNames.add(nameKey);
    for (const alias of record.aliases.split("|").filter(Boolean)) {
      if (alias.length < 2 || alias.length > 120) throw new Error(`Row ${line} has an invalid Wikidata alias.`);
    }
  }
  return records;
}

function sqlString(value) {
  return value === "" ? "null" : `'${value.replaceAll("'", "''")}'`;
}

function sqlTextArray(values) {
  return values.length ? `array[${values.map((value) => sqlString(value)).join(",")}]::text[]` : "array[]::text[]";
}

function buildSql(records) {
  const statements = [
    "begin;",
    "create temporary table institution_import_result (college_id uuid not null, inserted boolean not null) on commit drop;",
  ];

  for (const record of records) {
    const refs = record.source_references.split("|").filter(Boolean);
    const aliases = record.aliases.split("|").filter(Boolean);
    const selector = [
      record.aishe_code ? `c.aishe_code = ${sqlString(record.aishe_code)}` : null,
      record.source_institution_id ? `(c.source_system = ${sqlString(record.source_system)} and c.source_institution_id = ${sqlString(record.source_institution_id)})` : null,
      `(lower(c.name) = lower(${sqlString(record.official_name)}) and lower(coalesce(c.city,'')) = lower(${sqlString(record.city)}) and lower(coalesce(c.state,'')) = lower(${sqlString(record.state)}) and c.country_code = 'IN')`,
    ].filter(Boolean).join(" or ");
    statements.push(`do $import$
declare v_id uuid; v_inserted boolean := false;
begin
  select c.id into v_id from public.colleges c where ${selector}
  order by case when ${record.aishe_code ? `c.aishe_code = ${sqlString(record.aishe_code)}` : "false"} then 0 else 1 end
  limit 1 for update;
  if v_id is null then
    insert into public.colleges(name,country_code,state,city,website_url,district,institution_type,ownership_type,aishe_code,source_system,source_institution_id,source_name,source_references,source_updated_at,source_checked_at,source_license_status)
    values(${sqlString(record.official_name)},'IN',${sqlString(record.state)},${sqlString(record.city)},${sqlString(record.website_url)},${sqlString(record.district)},${sqlString(record.institution_type)},${sqlString(record.ownership_type)},${sqlString(record.aishe_code)},${sqlString(record.source_system)},${sqlString(record.source_institution_id)},${sqlString(record.source_name)},${sqlTextArray(refs)},${sqlString(record.source_updated_at)}::date,${sqlString(record.source_checked_at)}::date,${sqlString(record.source_license_status)})
    returning id into v_id;
    v_inserted := true;
  else
    update public.colleges set name=${sqlString(record.official_name)},country_code='IN',state=${sqlString(record.state)},city=${sqlString(record.city)},website_url=${sqlString(record.website_url)},district=${sqlString(record.district)},institution_type=${sqlString(record.institution_type)},ownership_type=${sqlString(record.ownership_type)},aishe_code=${sqlString(record.aishe_code)},source_system=${sqlString(record.source_system)},source_institution_id=${sqlString(record.source_institution_id)},source_name=${sqlString(record.source_name)},source_references=${sqlTextArray(refs)},source_updated_at=${sqlString(record.source_updated_at)}::date,source_checked_at=${sqlString(record.source_checked_at)}::date,source_license_status=${sqlString(record.source_license_status)},updated_at=statement_timestamp()
    where id=v_id;
  end if;
  insert into institution_import_result values(v_id,v_inserted);
  ${aliases.map((alias) => `insert into public.college_aliases(college_id,alias,source_name,source_url)
    values(v_id,${sqlString(alias)},${sqlString(record.source_name)},${sqlString(refs[0])}) on conflict do nothing;`).join("\n  ")}
end $import$;`);
  }

  statements.push(`update public.colleges as institution set affiliating_university_id = university.id
from public.colleges as university
where lower(institution.name) = lower('Army Institute of Technology')
  and lower(university.name) = lower('Savitribai Phule Pune University')
  and institution.affiliating_university_id is distinct from university.id;`);
  statements.push("select json_build_object('records',count(*),'inserted',count(*) filter (where inserted),'updated',count(*) filter (where not inserted),'states',array_agg(distinct c.state order by c.state)) from institution_import_result r join public.colleges c on c.id=r.college_id;");
  statements.push("commit;");
  return statements.join("\n");
}

function nullableSqlString(value) {
  return value ? sqlString(value) : "null";
}

function buildWikidataSql(records) {
  const values = records.map((record) => `(${sqlString(record.wikidata_qid)},${sqlString(record.official_name)},${sqlString(record.institution_type)},${nullableSqlString(record.location_label)},${nullableSqlString(record.parent_location_label)},${nullableSqlString(record.state)},${nullableSqlString(record.source_website_candidate)},${record.aliases ? sqlString(record.aliases) : "''"})`).join(",\n");
  return `begin;
create temporary table institution_import_input (
  wikidata_qid text primary key, official_name text not null, institution_type text not null,
  location_label text, parent_location_label text, state text, source_website_candidate text, aliases text not null default ''
) on commit drop;
insert into institution_import_input values ${values};
create temporary table institution_import_result as
select i.wikidata_qid, not exists(select 1 from public.colleges c where c.source_system='wikidata' and c.source_institution_id=i.wikidata_qid) as inserted
from institution_import_input i;
insert into public.colleges(name,country_code,state,city,district,website_url,institution_type,aishe_code,source_system,source_institution_id,source_name,source_references,source_updated_at,source_checked_at,source_license_status,source_location_label,source_parent_location_label,source_website_candidate,provenance_status)
select i.official_name,'IN',i.state,null,null,null,i.institution_type,null,'wikidata',i.wikidata_qid,'Wikidata structured data (CC0)',
  array['https://www.wikidata.org/wiki/'||i.wikidata_qid,'https://www.wikidata.org/wiki/Wikidata:Data_access']::text[],null,date '2026-12-15','cc0',
  i.location_label,i.parent_location_label,i.source_website_candidate,'supplementary_unverified'
from institution_import_input i
on conflict (source_system,source_institution_id) where source_system is not null and source_institution_id is not null
do update set name=excluded.name,country_code=excluded.country_code,state=excluded.state,city=null,district=null,website_url=null,
  institution_type=excluded.institution_type,source_name=excluded.source_name,source_references=excluded.source_references,
  source_updated_at=null,source_checked_at=excluded.source_checked_at,source_license_status='cc0',
  source_location_label=excluded.source_location_label,source_parent_location_label=excluded.source_parent_location_label,
  source_website_candidate=excluded.source_website_candidate,provenance_status='supplementary_unverified',is_active=true,updated_at=statement_timestamp();
create temporary table institution_alias_import_result(alias text not null,inserted boolean not null) on commit drop;
insert into institution_alias_import_result
select trim(a.alias),not exists(select 1 from public.college_aliases ca where lower(btrim(ca.alias))=lower(btrim(a.alias)))
from institution_import_input i join public.colleges c on c.source_system='wikidata' and c.source_institution_id=i.wikidata_qid
cross join lateral unnest(string_to_array(i.aliases,'|')) as a(alias) where trim(a.alias)<>'';
insert into public.college_aliases(college_id,alias,source_name,source_url,provenance_status)
select c.id,trim(a.alias),'Wikidata alt label (CC0)','https://www.wikidata.org/wiki/'||i.wikidata_qid,'supplementary_unverified'
from institution_import_input i join public.colleges c on c.source_system='wikidata' and c.source_institution_id=i.wikidata_qid
cross join lateral unnest(string_to_array(i.aliases,'|')) as a(alias) where trim(a.alias)<>'' on conflict do nothing;
select json_build_object('records',count(*),'inserted',count(*) filter(where r.inserted),'updated',count(*) filter(where not r.inserted),
  'states',coalesce(array_agg(distinct c.state order by c.state) filter(where c.state is not null),'{}'::text[]),
  'aliases', (select count(*) from institution_alias_import_result where inserted),
  'types',(select json_object_agg(t.institution_type,t.total) from (select c2.institution_type,count(*) total
    from institution_import_result r2 join public.colleges c2 on c2.source_system='wikidata' and c2.source_institution_id=r2.wikidata_qid group by c2.institution_type) t))
from institution_import_result r join public.colleges c on c.source_system='wikidata' and c.source_institution_id=r.wikidata_qid;
commit;`;
}

function runLocalImport(sql) {
  const expectedContainer = process.env.ZEVUNIO_LOCAL_DB_CONTAINER ?? "supabase_db_Zevunio";
  const containers = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
  if (!containers.includes(expectedContainer)) throw new Error("The importer requires the running Zevunio local Supabase database container. Remote database targets are not supported.");
  const running = execFileSync("docker", ["inspect", "--format", "{{.State.Running}}", expectedContainer], { encoding: "utf8" }).trim();
  if (running !== "true") throw new Error("The local Zevunio database container is not running.");
  return execFileSync("docker", ["exec", "-i", expectedContainer, "psql", "-U", "postgres", "-d", "postgres", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-f", "-"], {
    encoding: "utf8",
    input: sql,
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}

try {
    const isWikidataImport = csvPath.endsWith("wikidata-institutions-2026-12-15.csv");
  const records = isWikidataImport ? readWikidataAndValidate() : readAndValidate();
  const dryRun = process.argv.includes("--dry-run");
  const licenseReviewRequired = !isWikidataImport && records.some((record) =>
    ["permission-review-required", "permission-required", "unknown"].includes(record.source_license_status),
  );
  const provenanceReviewRequired = isWikidataImport || records.some((record) => record.source_license_status === "permission-review-required");
  if (dryRun) {
    process.stdout.write(`${JSON.stringify({ mode: "dry-run", source: isWikidataImport ? "Wikidata CC0 snapshot" : "curated reference CSV", validRecords: records.length, possibleExactDuplicateNames: records.filter((record) => record.possibleDuplicate).length, states: [...new Set(records.map(({ state }) => state).filter(Boolean))].sort(), licenseReviewRequired, provenanceReviewRequired }, null, 2)}\n`);
  } else {
    const result = runLocalImport(isWikidataImport ? buildWikidataSql(records) : buildSql(records));
    process.stdout.write(`${JSON.stringify({ mode: "local-import", source: isWikidataImport ? "Wikidata CC0 snapshot" : "curated reference CSV", database: "disposable local Zevunio Supabase", sourceRecords: records.length, licenseReviewRequired, provenanceReviewRequired, databaseResult: JSON.parse(result) }, null, 2)}\n`);
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "Institution import failed."}\n`);
  process.exitCode = 1;
}
