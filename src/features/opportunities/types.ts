import type { Database } from "@/types/database.types";

export type OpportunitySearchRow = Database["public"]["Functions"]["search_opportunities"]["Returns"][number];
export type OpportunityDisplayRow = OpportunitySearchRow & { banner_url: string | null; banner_alt_text: string | null };
export type OpportunityDashboardRow = Database["public"]["Functions"]["get_opportunity_dashboard"]["Returns"][number];
export type OpportunityCardData = Pick<OpportunitySearchRow,
  | "id" | "title" | "category_name" | "opportunity_type_name" | "host_name" | "host_is_verified"
  | "banner_path" | "state" | "city" | "participation_format" | "registration_deadline"
  | "registration_fee" | "currency_code" | "participation_mode" | "minimum_team_size" | "maximum_team_size"
  | "has_self_assessed_eligibility" | "registration_state" | "reasons"
> & { banner_url: string | null; banner_alt_text: string | null };

export type OpportunityFilters = {
  query?: string;
  categoryId?: string;
  typeId?: string;
  format?: Database["public"]["Enums"]["participation_format"];
  state?: string;
  city?: string;
  pricing?: "all" | "free" | "paid";
  registrationStatus?: "all" | "open" | "opening_soon";
  eventFrom?: string;
  eventTo?: string;
  registrationDeadlineFrom?: string;
  registrationDeadlineTo?: string;
  participationMode?: Database["public"]["Enums"]["participation_mode"];
  sort?: "recommended" | "recent" | "closing" | "upcoming";
  pageSize?: number;
  offset?: number;
  opportunityId?: string;
};

export function toIndiaDate(value: string | null, options: Intl.DateTimeFormatOptions = {}) {
  if (!value) return "Date to be announced";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
    ...options,
  }).format(date);
}

export function safeExternalHostname(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".invalid")) return host;
    if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

export function formatRegistrationFee(fee: number, currencyCode: string) {
  if (fee === 0) return "Free";
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(fee);
  } catch {
    return `${currencyCode} ${fee.toLocaleString("en-IN")}`;
  }
}
