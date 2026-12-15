"use client";

import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { revokeStudentVerification } from "@/features/verification/review-actions";

export function RevokeStudentButton({ userId, name }: { userId: string; name: string }) {
  return <form action={revokeStudentVerification} onSubmit={(event) => {
    if (!window.confirm(`Revoke current student verification for ${name}? This immediately blocks protected dashboard and opportunity access.`)) event.preventDefault();
  }}>
    <input name="userId" type="hidden" value={userId} />
    <Button type="submit" variant="danger"><ShieldAlert aria-hidden="true" className="size-4" />Revoke verification</Button>
  </form>;
}
