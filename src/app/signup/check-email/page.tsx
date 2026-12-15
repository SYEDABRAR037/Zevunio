import Link from "next/link";
import { Check, Mail, ShieldCheck } from "lucide-react";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthForm } from "@/features/auth/auth-form";

export const metadata = { title: "Check your email" };

export default function CheckEmailPage() {
  return (
    <AuthCard
      description="If the address can be registered, a confirmation link is on its way. Open it on this device to finish creating your account."
      eyebrow="One more step"
      title="Check your email"
      footer={<p className="text-center text-sm text-slate-600">Already confirmed? <Link className="font-semibold text-brand-primary hover:text-violet-800" href="/login">Log in</Link></p>}
    >
      <div className="rounded-2xl border border-violet-100 bg-violet-50 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-brand-primary"><Mail aria-hidden="true" className="size-5" /></span>
          <div>
            <p className="font-semibold text-brand-ink">Confirm your email address</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">The link expires for your protection. If it has expired, request another below.</p>
          </div>
        </div>
        <p className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-800"><Check aria-hidden="true" className="size-4" /> This step also helps protect account recovery.</p>
      </div>
      <div className="mt-7">
        <p className="mb-4 text-sm font-semibold text-brand-ink">Need another confirmation email?</p>
        <AuthForm mode="resend" />
      </div>
      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> Sign-up and recovery messages are sent only through the configured email verification flow.</p>
    </AuthCard>
  );
}
