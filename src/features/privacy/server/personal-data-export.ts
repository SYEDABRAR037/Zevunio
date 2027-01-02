import "server-only";

/**
 * Versioned field allowlist for the user-scoped export assembler. Inputs must come
 * from server-side RLS queries or a restricted user-owned RPC. This module
 * never accepts browser-provided database rows and never reads Storage bytes.
 */
export const PERSONAL_DATA_EXPORT_SCHEMA_VERSION = "1.0" as const;

const SECTION_FIELDS = {
  account: ["id", "email", "created_at", "email_confirmed_at"],
  profile: ["full_name", "biography", "created_at", "updated_at"],
  socialProfiles: ["linkedin_url", "instagram_url", "github_url", "portfolio_url", "achievements", "updated_at"],
  academic: ["institution_name", "institution_type", "state", "district", "city", "course_name", "specialisation_name", "academic_level", "current_class_or_year", "higher_secondary_stream", "expected_completion_year", "review_status", "verified_institution_name", "verified_institution_type", "verified_state", "verified_district", "verified_city", "verified_course_name", "verified_specialisation_name", "verified_academic_level", "verified_current_class_or_year", "verified_higher_secondary_stream"],
  verification: ["status", "submitted_at", "decided_at", "expires_at", "student_visible_reason_code", "student_visible_reason_text"],
  skills: ["id", "name", "created_at"],
  interests: ["id", "name", "category", "created_at"],
  customInterests: ["label", "created_at"],
  opportunityPreferences: ["id", "name", "created_at"],
  bookmarks: ["opportunity_id", "saved_at"],
  notificationPreferences: ["category", "in_app_enabled", "email_enabled", "telegram_enabled", "updated_at"],
  referrals: ["code", "status", "created_at", "qualified_at", "points_awarded", "reversed_at"],
  pointsLedger: ["entry_type", "amount", "created_at", "reversal_status"],
  ambassador: ["application_status", "membership_status", "cohort_name", "training_status", "created_at", "updated_at"],
  ambassadorRecognition: ["award_type", "status", "issued_at", "created_at"],
  // Notification titles and bodies can contain other people's or reviewer data.
  notifications: ["category", "created_at", "read_at", "archived_at"],
  privacyRequests: ["request_type", "status", "created_at", "updated_at", "student_visible_note"],
} as const;

type Primitive = string | number | boolean | null;
export type PersonalDataExportV1 = {
  schemaVersion: typeof PERSONAL_DATA_EXPORT_SCHEMA_VERSION;
  exportedAt: string;
  subjectUserId: string;
  data: Partial<Record<keyof typeof SECTION_FIELDS, Record<string, Primitive | Primitive[]> | Array<Record<string, Primitive | Primitive[]>>>>;
};

function safeValue(value: unknown): Primitive | Primitive[] | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return typeof value === "string" && value.length > 100_000 ? undefined : value;
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value) && value.length <= 2_000) {
    const items = value.filter((item): item is Primitive => item === null || typeof item === "string" || typeof item === "boolean" || (typeof item === "number" && Number.isFinite(item)));
    return items.length === value.length && items.every((item) => typeof item !== "string" || item.length <= 10_000) ? items : undefined;
  }
  return undefined;
}

function pickFields(value: unknown, fields: readonly string[]): Record<string, Primitive | Primitive[]> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const output: Record<string, Primitive | Primitive[]> = {};
  for (const field of fields) {
    const candidate = safeValue(input[field]);
    if (candidate !== undefined) output[field] = candidate;
  }
  return output;
}

function pickSection(value: unknown, fields: readonly string[]) {
  if (Array.isArray(value)) {
    if (value.length > 20_000) throw new Error("Export section exceeds the permitted row count.");
    return value.map((row) => pickFields(row, fields)).filter((row): row is Record<string, Primitive | Primitive[]> => row !== null);
  }
  return pickFields(value, fields);
}

export function buildPersonalDataExport(
  subjectUserId: string,
  verifiedAccountId: string,
  source: Record<string, unknown>,
  exportedAt = new Date(),
): PersonalDataExportV1 {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subjectUserId)
      || subjectUserId.toLowerCase() !== verifiedAccountId.toLowerCase()) {
    throw new Error("Export ownership could not be verified.");
  }
  const data: PersonalDataExportV1["data"] = {};
  for (const [section, fields] of Object.entries(SECTION_FIELDS) as Array<[keyof typeof SECTION_FIELDS, readonly string[]]>) {
    if (source[section] === undefined || source[section] === null) continue;
    const selected = pickSection(source[section], fields);
    if (selected !== null) data[section] = selected as never;
  }
  const account = data.account;
  const accountRow = Array.isArray(account) ? account[0] : account;
  if (!accountRow || accountRow.id !== subjectUserId) throw new Error("Export account identity did not match the authenticated subject.");
  return {
    schemaVersion: PERSONAL_DATA_EXPORT_SCHEMA_VERSION,
    exportedAt: exportedAt.toISOString(),
    subjectUserId,
    data,
  };
}
