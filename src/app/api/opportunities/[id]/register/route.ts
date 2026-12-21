import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireOpportunityStudent } from "@/features/opportunities/access";
import { safeExternalHostname } from "@/features/opportunities/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer" };
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "This registration link is unavailable." }, { status: 404, headers });
  const { supabase } = await requireOpportunityStudent(`/opportunities/${id}`);
  const { data, error } = await supabase.rpc("search_opportunities", { p_opportunity_id: id, p_page_size: 1 });
  const opportunity = data?.[0];
  const host = opportunity ? safeExternalHostname(opportunity.registration_url) : null;
  if (error || !opportunity || opportunity.registration_state !== "open" || !host || host.endsWith(".invalid")) {
    return NextResponse.json({ error: "Registration is no longer available." }, { status: 410, headers });
  }
  await supabase.rpc("record_opportunity_analytics", { p_opportunity_id: id, p_metric: "registration_click", p_event_id: randomUUID() });
  const response = NextResponse.redirect(opportunity.registration_url, 303);
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
}
