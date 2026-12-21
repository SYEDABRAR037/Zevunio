import "server-only";

import { redirect } from "next/navigation";
import { AccessDataUnavailableError, requireAuthenticatedUser } from "@/features/auth/server/access";
import type { Database } from "@/types/database.types";

export type OrganisationWorkspace = {
  id: string;
  name: string;
  website_url: string | null;
  description: string;
  state: string | null;
  city: string | null;
  permission: Database["public"]["Enums"]["organisation_permission"];
  verificationStatus: Database["public"]["Enums"]["verification_status"];
  expiresAt: string | null;
};

export async function getOrganisationWorkspaces(returnPath = "/organiser/dashboard") {
  const { supabase, userId } = await requireAuthenticatedUser(returnPath);
  const { data: memberships, error: memberError } = await supabase
    .from("organisation_members")
    .select("organisation_id,permission")
    .eq("user_id", userId);
  if (memberError) throw new AccessDataUnavailableError();
  const ids = (memberships ?? []).map((row) => row.organisation_id);
  if (!ids.length) return { ...{ supabase, userId }, workspaces: [] as OrganisationWorkspace[] };

  const [{ data: organisations, error: orgError }, { data: verifications, error: verificationError }] = await Promise.all([
    supabase.from("organisations").select("id,name,website_url,description,state,city").in("id", ids),
    supabase.from("organiser_verifications").select("organisation_id,status,expires_at").in("organisation_id", ids),
  ]);
  if (orgError || verificationError) throw new AccessDataUnavailableError();
  const organisationById = new Map((organisations ?? []).map((row) => [row.id, row]));
  const verificationById = new Map((verifications ?? []).map((row) => [row.organisation_id, row]));
  const workspaces = (memberships ?? []).flatMap((membership) => {
    const organisation = organisationById.get(membership.organisation_id);
    const verification = verificationById.get(membership.organisation_id);
    if (!organisation || !verification) return [];
    const expired = verification.status === "approved" && verification.expires_at !== null && Date.parse(verification.expires_at) <= Date.now();
    return [{
      ...organisation,
      permission: membership.permission,
      verificationStatus: expired ? "expired" as const : verification.status,
      expiresAt: verification.expires_at,
    }];
  });
  return { supabase, userId, workspaces };
}

export async function requireOrganisationWorkspace(
  organisationId?: string,
  allowed: Database["public"]["Enums"]["organisation_permission"][] = ["owner", "admin", "publisher", "editor", "viewer"],
  returnPath = "/organiser/dashboard",
) {
  const context = await getOrganisationWorkspaces(returnPath);
  if (!context.workspaces.length) redirect("/onboarding/organiser");
  const workspace = context.workspaces.find((item) => item.id === organisationId) ?? (!organisationId ? context.workspaces[0] : undefined);
  if (!workspace) redirect("/organiser/dashboard?error=organisation");
  if (!allowed.includes(workspace.permission)) redirect("/organiser/dashboard?error=permission");
  return { ...context, workspace };
}
