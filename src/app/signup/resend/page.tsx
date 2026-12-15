import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = { title: "Resend confirmation" };

export default function ResendSignupConfirmationPage() {
  return (
    <AuthCard
      description="Enter the address used during sign-up. We’ll show the same response whether or not a confirmation can be sent."
      eyebrow="Email confirmation"
      title="Resend your link"
    >
      <AuthForm mode="resend" />
    </AuthCard>
  );
}
