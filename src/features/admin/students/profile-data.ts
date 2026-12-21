export type ProfileFieldValue = string | number | boolean | null;

export type AdminStudentDetails = {
  account: {
    user_id: string;
    full_name: string;
    email: string | null;
    registered_at: string;
    email_confirmed_at: string | null;
    account_status: string;
    profile_complete: boolean;
  };
  missing_profile_fields: string[];
  academics: {
    claimed: Record<string, ProfileFieldValue>;
    approved: Record<string, ProfileFieldValue>;
  };
  personal: {
    bio: string | null;
    photo_available: boolean;
    skills: string[];
    interests: string[];
    custom_interests: string[];
    discovery: { explore_everything: boolean; all_opportunity_types: boolean };
    opportunity_types: string[];
    social: {
      linkedin: string | null;
      instagram: string | null;
      github: string | null;
      portfolio: string | null;
      achievements: string[];
    };
  };
  verification: {
    status: string;
    submitted_at: string | null;
    reviewed_at: string | null;
    expires_at: string | null;
    rejection_reason_code: string | null;
    history: Array<{
      action: string;
      created_at: string;
      actor_id: string | null;
      metadata: Record<string, unknown>;
    }>;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`Unexpected administrator profile response at ${path}.`);
  return value;
}

function requiredString(value: unknown, path: string): string {
  if (typeof value !== "string") throw new Error(`Unexpected administrator profile response at ${path}.`);
  return value;
}

function nullableString(value: unknown, path: string): string | null {
  if (value === null) return null;
  return requiredString(value, path);
}

function requiredBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new Error(`Unexpected administrator profile response at ${path}.`);
  return value;
}

function stringArray(value: unknown, path: string): string[] {
  if (value === null) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`Unexpected administrator profile response at ${path}.`);
  }
  return value;
}

function profileFieldMap(value: unknown, path: string): Record<string, ProfileFieldValue> {
  const values = record(value, path);
  const result: Record<string, ProfileFieldValue> = {};
  for (const [key, fieldValue] of Object.entries(values)) {
    if (fieldValue !== null && typeof fieldValue !== "string" && typeof fieldValue !== "number" && typeof fieldValue !== "boolean") {
      throw new Error(`Unexpected administrator profile response at ${path}.${key}.`);
    }
    result[key] = fieldValue;
  }
  return result;
}

function verificationHistory(value: unknown): AdminStudentDetails["verification"]["history"] {
  if (value === null) return [];
  if (!Array.isArray(value)) throw new Error("Unexpected administrator profile response at verification.history.");
  return value.map((entry, index) => {
    const event = record(entry, `verification.history[${index}]`);
    const metadata = record(event.metadata, `verification.history[${index}].metadata`);
    return {
      action: requiredString(event.action, `verification.history[${index}].action`),
      created_at: requiredString(event.created_at, `verification.history[${index}].created_at`),
      actor_id: nullableString(event.actor_id, `verification.history[${index}].actor_id`),
      metadata,
    };
  });
}

export function parseAdminStudentDetails(value: unknown): AdminStudentDetails {
  const root = record(value, "root");
  const account = record(root.account, "account");
  const academics = record(root.academics, "academics");
  const personal = record(root.personal, "personal");
  const discovery = record(personal.discovery, "personal.discovery");
  const social = record(personal.social, "personal.social");
  const verification = record(root.verification, "verification");

  return {
    account: {
      user_id: requiredString(account.user_id, "account.user_id"),
      full_name: requiredString(account.full_name, "account.full_name"),
      email: nullableString(account.email, "account.email"),
      registered_at: requiredString(account.registered_at, "account.registered_at"),
      email_confirmed_at: nullableString(account.email_confirmed_at, "account.email_confirmed_at"),
      account_status: requiredString(account.account_status, "account.account_status"),
      profile_complete: requiredBoolean(account.profile_complete, "account.profile_complete"),
    },
    missing_profile_fields: stringArray(root.missing_profile_fields, "missing_profile_fields"),
    academics: {
      claimed: profileFieldMap(academics.claimed, "academics.claimed"),
      approved: profileFieldMap(academics.approved, "academics.approved"),
    },
    personal: {
      bio: nullableString(personal.bio, "personal.bio"),
      photo_available: requiredBoolean(personal.photo_available, "personal.photo_available"),
      skills: stringArray(personal.skills, "personal.skills"),
      interests: stringArray(personal.interests, "personal.interests"),
      custom_interests: stringArray(personal.custom_interests, "personal.custom_interests"),
      discovery: {
        explore_everything: requiredBoolean(discovery.explore_everything, "personal.discovery.explore_everything"),
        all_opportunity_types: requiredBoolean(discovery.all_opportunity_types, "personal.discovery.all_opportunity_types"),
      },
      opportunity_types: stringArray(personal.opportunity_types, "personal.opportunity_types"),
      social: {
        linkedin: nullableString(social.linkedin, "personal.social.linkedin"),
        instagram: nullableString(social.instagram, "personal.social.instagram"),
        github: nullableString(social.github, "personal.social.github"),
        portfolio: nullableString(social.portfolio, "personal.social.portfolio"),
        achievements: stringArray(social.achievements, "personal.social.achievements"),
      },
    },
    verification: {
      status: requiredString(verification.status, "verification.status"),
      submitted_at: nullableString(verification.submitted_at, "verification.submitted_at"),
      reviewed_at: nullableString(verification.reviewed_at, "verification.reviewed_at"),
      expires_at: nullableString(verification.expires_at, "verification.expires_at"),
      rejection_reason_code: nullableString(verification.rejection_reason_code, "verification.rejection_reason_code"),
      history: verificationHistory(verification.history),
    },
  };
}
