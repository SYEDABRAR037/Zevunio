import Link from "next/link";
import { cookies } from "next/headers";
import { AuthCard } from "@/features/auth/auth-card";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = noIndexMetadata("Student sign up");

export default async function StudentSignupPage({ searchParams }: PageProps<"/signup/student">) {
  const initialEmail = (await cookies()).get("zevunio_signup_email")?.value ?? "";
  const cookieStore = await cookies();
  const params = await searchParams;
  const referral = params.ref;
  const ambassador = params.ambassador;
  const cookieReferral = cookieStore.get("zevunio_ambassador_referral")?.value ?? "";
  const cookieAmbassador = cookieStore.get("zevunio_ambassador_tracking")?.value ?? "";
  const candidate = typeof referral === "string" ? referral : cookieReferral;
  const initialReferralCode = /^ZEV-[A-F0-9]{16}$/i.test(candidate) ? candidate.toUpperCase() : "";
  const ambassadorCandidate = typeof ambassador === "string" ? ambassador : cookieAmbassador;
  const initialAmbassadorCode = /^[a-f0-9]{36}$/.test(ambassadorCandidate) ? ambassadorCandidate : "";
  return (
    <AuthCard
      backHref="/signup"
      description={initialReferralCode
        ? "A student invited you to Zevunio. Review or change the optional referral code before creating your account."
        : "Create your student account with an email address you control. You’ll confirm it before signing in, then add your college profile."}
      eyebrow="Student account"
      title="Start with your name"
      footer={<p className="text-center text-sm text-slate-600">Organise events? <Link className="font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/signup/organiser">Create an organiser account</Link></p>}
    >
      <AuthForm accountType="student" initialEmail={initialEmail} initialReferralCode={initialReferralCode} initialAmbassadorCode={initialAmbassadorCode} mode="signup" />
    </AuthCard>
  );
}
