import Link from "next/link";
import { ArrowLeft, ShieldCheck, UserRoundMinus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireOrganisationWorkspace } from "@/features/organiser/access";
import { InvitationForm } from "@/features/organiser/invitation-form";
import { removeOrganisationMemberAction, revokeOrganisationInvitationAction } from "@/features/organiser/actions";

export const metadata = { title: "Organisation team" };
export const dynamic = "force-dynamic";

export default async function OrganisationTeamPage({ searchParams }: { searchParams: Promise<{ organisation?: string; error?: string }> }) {
  const { organisation, error } = await searchParams;
  const { supabase, workspace, userId } = await requireOrganisationWorkspace(organisation, ["owner", "admin"], "/organiser/team");
  const [{ data: members, error: membersError }, { data: invitations, error: invitationsError }] = await Promise.all([
    supabase.rpc("organisation_team_members", { p_organisation_id: workspace.id }),
    supabase.from("organisation_invitations").select("id,invited_email,permission,expires_at,created_at")
      .eq("organisation_id", workspace.id).is("accepted_at", null).is("revoked_at", null).order("created_at", { ascending: false }),
  ]);
  if (membersError || invitationsError) throw new Error("Organisation team details could not be loaded.");
  return (
    <div className="mx-auto max-w-4xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-primary-contrast" href="/organiser/dashboard"><ArrowLeft aria-hidden="true" className="size-4" />Organisation workspace</Link>
      <div className="mt-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">{workspace.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-ink">Team and permissions</h1><p className="mt-2 text-sm leading-6 text-slate-600">Organisation roles apply only to this workspace. They do not grant student verification, event endorsement or platform administration.</p></div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">The requested change could not be completed.</p>}
      <Card className="mt-7 rounded-[28px] p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-brand-ink"><ShieldCheck aria-hidden="true" className="size-5 text-brand-primary-contrast" />Current members</h2>
        <ul className="mt-4 divide-y divide-slate-100">{(members ?? []).map((member) => <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium text-brand-ink">{member.display_name || "Zevunio member"}{member.user_id === userId ? " · you" : ""}</p><p className="mt-1 text-xs text-slate-500">{member.permission} · joined {new Date(member.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p></div>{member.permission !== "owner" && <form action={removeOrganisationMemberAction}><input name="organisation_id" type="hidden" value={workspace.id} /><input name="user_id" type="hidden" value={member.user_id} /><button className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50" type="submit"><UserRoundMinus aria-hidden="true" className="size-4" />Remove</button></form>}</li>)}</ul>
      </Card>
      <Card className="mt-5 rounded-[28px] p-5 sm:p-7">
        <h2 className="text-lg font-semibold text-brand-ink">Open invitations</h2>
        {!invitations?.length ? <p className="mt-3 text-sm text-slate-600">There are no active invitations.</p> : <ul className="mt-3 divide-y divide-slate-100">{invitations.map((invite) => <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium text-brand-ink">{invite.invited_email}</p><p className="mt-1 text-xs text-slate-500">{invite.permission} · expires {new Date(invite.expires_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p></div><form action={revokeOrganisationInvitationAction}><input name="organisation_id" type="hidden" value={workspace.id} /><input name="invitation_id" type="hidden" value={invite.id} /><button className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100" type="submit">Revoke</button></form></li>)}</ul>}
        <InvitationForm organisationId={workspace.id} />
      </Card>
    </div>
  );
}
