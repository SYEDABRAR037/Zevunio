import Link from "next/link";
import { cookies } from "next/headers";
import { AuthCard } from "@/features/auth/auth-card";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = noIndexMetadata("Organiser sign up");

export default async function OrganiserSignupPage() {
  const initialEmail = (await cookies()).get("zevunio_signup_email")?.value ?? "";
  return (
    <AuthCard
      backHref="/signup"
      description="Create an organiser account to begin organisation onboarding. Publishing tools become available after your organisation is approved."
      eyebrow="Organiser account"
      title="Bring opportunities to students"
      footer={<p className="text-center text-sm text-slate-600">Joining as a student? <Link className="font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/signup/student">Create a student account</Link></p>}
    >
      <AuthForm accountType="organiser" initialEmail={initialEmail} mode="signup" />
    </AuthCard>
  );
}
