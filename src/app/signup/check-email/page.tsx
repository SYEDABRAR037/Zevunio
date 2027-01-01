import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";
import { noIndexMetadata } from "@/lib/seo/no-index-metadata";

export const metadata = noIndexMetadata("Check your email");
export const dynamic = "force-dynamic";

function isLocalDevelopment() {
  if (process.env.NODE_ENV === "production") return false;
  try {
    const hostname = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000").hostname;
    return hostname === "127.0.0.1" || hostname === "localhost";
  } catch {
    return false;
  }
}

export default async function CheckEmailPage() {
  const cookieStore = await cookies();
  const email = cookieStore.get("zevunio_signup_email")?.value;
  const accountType = cookieStore.get("zevunio_signup_account_type")?.value === "organiser" ? "organiser" : "student";
  const resendCooldownUntil = cookieStore.get("zevunio_resend_cooldown_until")?.value ?? "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/signup");

  const editEmailHref = accountType === "organiser" ? "/signup/organiser" : "/signup/student";

  return (
    <AuthCard
      backHref="/"
      description="If a confirmation is available for this address, it should arrive shortly. If you already have an account, sign in or reset your password."
      eyebrow="One more step"
      title="Check your email"
      footer={<Link className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-brand-ink hover:bg-slate-50" href="/login"><ArrowLeft aria-hidden="true" className="size-4" />Back to sign in</Link>}
    >
      <section aria-labelledby="confirmation-title" className="rounded-2xl border border-brand-pale bg-brand-pale p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-primary-contrast"><Mail aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="font-semibold text-brand-ink" id="confirmation-title">Confirm your email address</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">If you’re waiting for a confirmation message, it will be sent to</p>
            <p className="mt-1 break-all font-semibold text-brand-ink" data-testid="confirmation-email">{email}</p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-slate-600">Once confirmed, you’ll continue to {accountType === "organiser" ? "organisation" : "student"} onboarding. Check your spam or junk folder if it doesn’t arrive soon.</p>
        <Link className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-brand-primary-contrast underline-offset-4 hover:underline" href={editEmailHref}>Entered the wrong email? Correct it</Link>
      </section>

      <div className="mt-7">
        <p className="mb-4 text-sm font-semibold text-brand-ink">Didn’t receive the message?</p>
        <AuthForm accountType={accountType} initialEmail={email} mode="resend" resendCooldownUntil={resendCooldownUntil} />
      </div>

      <p className="mt-4 text-center text-sm text-slate-600">Already have an account? <Link className="font-semibold text-brand-primary-contrast underline-offset-4 hover:underline" href="/forgot-password">Reset your password</Link></p>

      {isLocalDevelopment() && (
        <aside className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          <p className="font-semibold">Local development email</p>
          <p>Confirmation messages for this local app are captured in Supabase Mailpit.</p>
          <a className="mt-2 inline-flex min-h-10 items-center font-semibold underline underline-offset-4" href="http://127.0.0.1:54324" rel="noreferrer" target="_blank">Open local Mailpit</a>
        </aside>
      )}

      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />Your address is shown only in this short-lived confirmation step and is not included in the page URL.</p>
    </AuthCard>
  );
}
