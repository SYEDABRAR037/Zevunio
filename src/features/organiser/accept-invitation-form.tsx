"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { acceptOrganisationInvitationAction, type OrganiserActionState } from "@/features/organiser/actions";

const STORAGE_KEY = "zevunio:organisation-invitation";

export function AcceptInvitationForm() {
  const router = useRouter();
  const [state, action, pending] = useActionState(acceptOrganisationInvitationAction, {} as OrganiserActionState);
  const [token, setToken] = useState("");
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const fromLink = fragment.get("token") ?? "";
    const saved = fromLink || window.sessionStorage.getItem(STORAGE_KEY) || "";
    if (/^[a-f0-9]{64}$/.test(saved)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Initial invitation state is read from the URL fragment after hydration.
      setToken(saved);
      window.sessionStorage.setItem(STORAGE_KEY, saved);
    }
    if (window.location.hash) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }, []);
  useEffect(() => {
    if (!state.message) return;
    window.sessionStorage.removeItem(STORAGE_KEY);
    router.replace("/organiser/dashboard?invitation=accepted");
  }, [router, state.message]);
  return <form action={action} className="mt-6 space-y-4">
    <input name="token" type="hidden" value={token} />
    {!token && <p className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">Open the complete invitation link you received. If you were asked to sign in, return to that link in this browser after signing in.</p>}
    {state.error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">{state.error}</p>}
    <Button disabled={pending || token.length !== 64} type="submit">{pending ? "Accepting…" : "Accept organisation invitation"}</Button>
    <p className="text-sm text-slate-600">Need to sign in first? <Link className="font-semibold text-brand-primary-contrast underline" href="/login?next=%2Forganiser%2Finvitations%2Faccept">Sign in to Zevunio</Link>, then open the invitation link again.</p>
    <p className="text-xs leading-5 text-slate-500">Acceptance is allowed only for the exact confirmed email address to which the link was issued. The token is removed from the address bar and consumed once.</p>
  </form>;
}
