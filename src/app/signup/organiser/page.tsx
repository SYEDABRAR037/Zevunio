import Link from "next/link";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = { title: "Organiser sign up" };

export default function OrganiserSignupPage() {
  return (
    <AuthCard
      backHref="/signup"
      description="Create an organiser account to begin organisation onboarding. Publishing tools become available after your organisation is approved."
      eyebrow="Organiser account"
      title="Bring opportunities to students"
      footer={<p className="text-center text-sm text-slate-600">Joining as a student? <Link className="font-semibold text-brand-primary hover:text-violet-800" href="/signup/student">Create a student account</Link></p>}
    >
      <AuthForm accountType="organiser" mode="signup" />
    </AuthCard>
  );
}
