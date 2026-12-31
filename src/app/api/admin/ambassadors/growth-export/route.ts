import { requireAdministrator } from "@/features/auth/server/access";
import { getAdminAmbassadorGrowth } from "@/features/ambassadors/server/growth-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const uuid = (value: string | null) => value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null;
const date = (value: string | null) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
};
const csv = (value: unknown) => {
  const text = String(value ?? "");
  const safe = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export async function GET(request: Request) {
  const { supabase } = await requireAdministrator("/admin/ambassadors/growth");
  const query = new URL(request.url).searchParams;
  const data = await getAdminAmbassadorGrowth(supabase, {
    since: date(query.get("since")), until: date(query.get("until")),
    programmeId: uuid(query.get("programme_id")), cohortId: uuid(query.get("cohort_id")),
    collegeId: uuid(query.get("college_id")), campaignId: uuid(query.get("campaign_id")), offset: 0,
  });
  const lines = [
    ["scope", "name", "state", "suppressed", "active_ambassadors", "visits", "attributed_signups", "email_confirmed", "verified_students", "qualified_referrals", "impact_score"].map(csv).join(","),
  ];
  for (const [scope, rows] of [["programme", data.programmes ?? []], ["cohort", data.cohorts ?? []], ["campus", data.campuses ?? []]] as const) {
    for (const row of rows) lines.push([scope, row.name, row.state ?? "", row.suppressed, row.active_ambassadors ?? "", row.visits ?? "", row.attributed_signups ?? "", "", "", row.qualified_referrals ?? "", row.impact_score ?? ""].map(csv).join(","));
  }
  for (const row of data.rows ?? []) lines.push(["campaign", row.title, "", row.suppressed, "", row.visits ?? "", row.attributed_signups ?? "", row.email_confirmed ?? "", row.verified_students ?? "", row.qualified_referrals ?? "", ""].map(csv).join(","));
  return new Response(lines.join("\r\n"), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="zevunio-campus-growth-aggregates.csv"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
