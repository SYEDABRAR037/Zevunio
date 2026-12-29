"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export async function markMyVerificationNotificationsRead(_formData: FormData): Promise<void> {
  void _formData;
  const { supabase, userId } = await requireAuthenticatedUser("/verification/status");
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("user_id", userId).eq("kind", "verification_update").is("read_at", null);
  if (error) redirect("/verification/status?notifications=error");
  revalidatePath("/verification/status");
  redirect("/verification/status?notifications=read");
}
