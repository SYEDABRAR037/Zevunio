"use client";

import Image from "next/image";
import { useState } from "react";

export function StudentAvatar({ userId, name }: { userId: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "S";
  return failed ? <span aria-label={`${initials} initials`} className="grid size-11 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-semibold text-brand-primary">{initials}</span>
    : <Image alt={`${name} profile photo`} className="size-11 shrink-0 rounded-full bg-violet-50 object-cover" height={44} width={44} unoptimized src={`/api/profile-photo?userId=${encodeURIComponent(userId)}`} onError={() => setFailed(true)} />;
}
