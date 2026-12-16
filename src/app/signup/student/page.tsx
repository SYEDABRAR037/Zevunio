import Link from "next/link";
import { cookies } from "next/headers";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = { title: "Student sign up" };

export default async function StudentSignupPage() {
  const initialEmail = (await cookies()).get("zevunio_signup_email")?.value ?? "";
  return (
    <AuthCard
      backHref="/signup"
      description="Create your student account with an email address you control. You’ll confirm it before signing in, then add your college profile."
      eyebrow="Student account"
      title="Start with your name"
      footer={<p className="text-center text-sm text-slate-600">Organise events? <Link className="font-semibold text-brand-primary-contrast hover:text-violet-800" href="/signup/organiser">Create an organiser account</Link></p>}
    >
      <AuthForm accountType="student" initialEmail={initialEmail} mode="signup" />
    </AuthCard>
  );
}
