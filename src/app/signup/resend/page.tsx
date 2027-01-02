import { cookies } from "next/headers";
import { AuthCard } from "@/features/auth/auth-card";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = noIndexMetadata("Resend confirmation");

export default async function ResendSignupConfirmationPage() {
  const cookieStore = await cookies();
  const email = cookieStore.get("zevunio_signup_email")?.value ?? "";
  const accountType = cookieStore.get("zevunio_signup_account_type")?.value === "organiser" ? "organiser" : "student";
  const resendCooldownUntil = cookieStore.get("zevunio_resend_cooldown_until")?.value ?? "";
  return (
    <AuthCard
      description="Enter the address used during sign-up. We’ll show the same response whether or not a confirmation can be sent."
      eyebrow="Email confirmation"
      title="Resend your link"
    >
      <AuthForm accountType={accountType} initialEmail={email} mode="resend" resendCooldownUntil={resendCooldownUntil} />
    </AuthCard>
  );
}
