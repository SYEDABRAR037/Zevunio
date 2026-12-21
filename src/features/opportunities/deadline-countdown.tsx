"use client";

import { useEffect, useState } from "react";

export function DeadlineCountdown({ deadline }: { deadline: string }) {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setRemaining(new Date(deadline).getTime() - Date.now());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  if (remaining === null) return <span aria-live="polite">Checking time remaining…</span>;
  if (remaining <= 0) return <span aria-live="polite">Registration has closed</span>;
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return <span aria-live="polite">{days ? `${days}d ` : ""}{hours}h {minutes}m remaining</span>;
}
