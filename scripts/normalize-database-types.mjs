import { readFile, writeFile } from "node:fs/promises";

const generatedTypesPath = new URL("../src/types/database.types.ts", import.meta.url);
let generatedTypes = await readFile(generatedTypesPath, "utf8");

for (const functionName of ["save_student_onboarding_draft_v2", "save_student_onboarding_v2", "save_review_communication_preferences"]) {
  const marker = `"${functionName}":\n{ Args: {`;
  const start = generatedTypes.indexOf(marker);
  if (start < 0) continue;
  const end = generatedTypes.indexOf(" }; Returns:", start);
  if (end < 0) continue;
  let args = generatedTypes.slice(start, end);
  for (const argumentName of ["p_academic_year", "p_branch_id", "p_college_id", "p_programme_duration_years", "p_whatsapp_e164"]) {
    const pattern = new RegExp(`("${argumentName}": )(number|string)(?! \\| null)`);
    args = args.replace(pattern, "$1$2 | null");
  }
  for (const argumentName of [
    "p_custom_course_name", "p_custom_institution_city", "p_custom_institution_name",
    "p_custom_institution_state", "p_custom_institution_type", "p_custom_institution_website",
    "p_custom_specialisation_name",
  ]) {
    args = args.replace(`"${argumentName}": string`, `"${argumentName}": string | null`);
  }
  generatedTypes = generatedTypes.slice(0, start) + args + generatedTypes.slice(end);
}

await writeFile(generatedTypesPath, generatedTypes.replace(/[\t ]+$/gm, ""));
