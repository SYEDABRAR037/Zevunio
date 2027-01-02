"use client";

import Image from "next/image";
import { useState } from "react";

export function StudentAvatar({ userId, name, hasPhoto, size = 44 }: { userId: string; name: string; hasPhoto: boolean; size?: 44 | 64 }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "S";
  const sizeClass = size === 64 ? "size-16 text-lg" : "size-11 text-sm";
  return !hasPhoto || failed
    ? <span aria-label={`${initials} initials`} className={`grid ${sizeClass} shrink-0 place-items-center rounded-full bg-brand-pale font-semibold text-brand-deep`}>{initials}</span>
    : <Image alt={`Profile photograph for ${name}`} className={`${sizeClass.split(" ")[0]} shrink-0 rounded-full bg-brand-pale object-cover`} height={size} width={size} loading="eager" unoptimized src={`/api/profile-photo?userId=${encodeURIComponent(userId)}`} onError={() => setFailed(true)} />;
}
