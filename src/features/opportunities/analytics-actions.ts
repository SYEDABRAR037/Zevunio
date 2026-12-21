"use server";

import { requireOpportunityStudent } from "@/features/opportunities/access";

export async function recordStudentOpportunityEvent(opportunityId: string, metric: "detail_view" | "bookmark" | "registration_click", eventId: string) {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(opportunityId) || !uuidPattern.test(eventId) || !["detail_view", "bookmark", "registration_click"].includes(metric)) return;
  const { supabase } = await requireOpportunityStudent("/opportunities");
  await supabase.rpc("record_opportunity_analytics", { p_opportunity_id: opportunityId, p_metric: metric, p_event_id: eventId });
}
