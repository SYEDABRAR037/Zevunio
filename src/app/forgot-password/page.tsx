import Link from "next/link";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";

export const metadata = noIndexMetadata("Reset your password");

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      description="Enter your account email. If it’s registered, we’ll send a private reset link that expires."
      eyebrow="Account recovery"
      title="Reset your password"
      footer={<p className="text-center text-sm text-slate-600">Remembered it? <Link className="font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/login">Return to log in</Link></p>}
    >
      <AuthForm mode="forgot" />
    </AuthCard>
  );
}
