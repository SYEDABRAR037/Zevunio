"use client";

import { useEffect, useRef } from "react";
import { recordStudentOpportunityEvent } from "@/features/opportunities/analytics-actions";

export function DetailViewAnalytics({ opportunityId }: { opportunityId: string }) {
  const eventId = useRef<string>("");
  useEffect(() => {
    eventId.current ||= crypto.randomUUID();
    void recordStudentOpportunityEvent(opportunityId, "detail_view", eventId.current).catch(() => undefined);
  }, [opportunityId]);
  return null;
}
