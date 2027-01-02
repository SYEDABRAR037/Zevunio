import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";
import { requireAuthenticatedUser } from "@/features/auth/server/access";

export const metadata = noIndexMetadata("Choose a new password");
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  await requireAuthenticatedUser("/reset-password");

  return (
    <AuthCard
      description="Choose a new password for your account. Use at least 12 characters with an uppercase letter, lowercase letter, and number."
      eyebrow="Secure your account"
      title="Choose a new password"
    >
      <AuthForm mode="reset" />
    </AuthCard>
  );
}
