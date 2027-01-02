import Link from "next/link";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";
import { getSafeReturnPath } from "@/lib/auth/redirects";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";

type LoginPageProps = {
  searchParams: Promise<{ next?: string; passwordUpdated?: string; authError?: string }>;
};

export const metadata = noIndexMetadata("Log in");
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = getSafeReturnPath(params.next);

  return (
    <AuthCard
      description="Log in to continue to your Zevunio account. Your student opportunity access depends on current verification status."
      eyebrow="Welcome back"
      title="Log in to Zevunio"
    >
      {params.passwordUpdated === "1" && <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900" role="status">Your password has been updated. Log in with your new password.</p>}
      {params.authError && <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900" role="status">That email link could not be used. Request a fresh confirmation or reset link.</p>}
      <AuthForm mode="login" nextPath={nextPath} />
      <p className="mt-7 text-center text-sm text-slate-600">
        New to Zevunio? <Link className="font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/signup">Choose an account type</Link>
      </p>
    </AuthCard>
  );
}
