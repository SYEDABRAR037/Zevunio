"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  forgotPasswordAction,
  resendConfirmationAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
  type AuthActionState,
} from "@/features/auth/actions";

type AccountType = "student" | "organiser";
type FormMode = "login" | "signup" | "resend" | "forgot" | "reset";

type AuthFormProps = {
  mode: FormMode;
  accountType?: AccountType;
  nextPath?: string;
  initialEmail?: string;
  initialReferralCode?: string;
  initialAmbassadorCode?: string;
  resendCooldownUntil?: string;
};

const initialState: AuthActionState = {};

function Field({
  autoComplete,
  label,
  minLength,
  name,
  placeholder,
  required = true,
  defaultValue,
  type = "text",
}: {
  autoComplete?: string;
  label: string;
  minLength?: number;
  name: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  type?: string;
}) {
  return (
    <FormField htmlFor={name} label={label}>
      <Input
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        id={name}
        minLength={minLength}
        name={name}
        placeholder={placeholder}
        required={required}
        type={type}
      />
    </FormField>
  );
}

function FormFeedback({ state }: { state: AuthActionState }) {
  if (state.error) {
    return <p aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-6 text-rose-800" role="alert">{state.error}</p>;
  }

  if (state.message) {
    return <p aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm leading-6 text-emerald-900" role="status">{state.message}</p>;
  }

  return null;
}

function SubmitButton({ children, pending }: { children: string; pending: boolean }) {
  return (
    <Button
      className="min-h-12 w-full px-5 py-3"
      disabled={pending}
      type="submit"
    >
      {pending ? "Please wait…" : children}
    </Button>
  );
}

export function AuthForm({ mode, accountType = "student", nextPath = "/dashboard", initialEmail = "", initialReferralCode = "", initialAmbassadorCode = "", resendCooldownUntil = "" }: AuthFormProps) {
  if (mode === "signup") {
    return <SignupForm accountType={accountType} initialEmail={initialEmail} initialReferralCode={initialReferralCode} initialAmbassadorCode={initialAmbassadorCode} />;
  }

  if (mode === "login") {
    return <LoginForm nextPath={nextPath} />;
  }

  if (mode === "resend") {
    return <ResendConfirmationForm accountType={accountType} initialEmail={initialEmail} resendCooldownUntil={resendCooldownUntil} />;
  }

  if (mode === "forgot") {
    return <ForgotPasswordForm />;
  }

  return <ResetPasswordForm />;
}

function SignupForm({ accountType, initialEmail, initialReferralCode, initialAmbassadorCode }: { accountType: AccountType; initialEmail: string; initialReferralCode: string; initialAmbassadorCode: string }) {
  const [state, action, pending] = useActionState(signUpAction, initialState);

  return (
    <form action={action} className="grid gap-5">
      <input name="accountType" type="hidden" value={accountType} />
      <Field autoComplete="name" label="Full name" name="fullName" placeholder="The name you go by" />
      <Field autoComplete="email" defaultValue={initialEmail} label="Email address" name="email" placeholder="you@example.com" type="email" />
      <Field autoComplete="new-password" label="Password" minLength={12} name="password" placeholder="At least 12 characters" type="password" />
      <Field autoComplete="new-password" label="Confirm password" minLength={12} name="confirmPassword" placeholder="Enter the same password again" type="password" />
      {accountType === "student" && <div className="grid gap-1.5"><label className="text-sm font-medium text-slate-700" htmlFor="referralCode">Referral code <span className="font-normal text-slate-500">(optional)</span></label><Input autoComplete="off" defaultValue={initialReferralCode} id="referralCode" maxLength={20} name="referralCode" placeholder="ZEV-…" spellCheck={false} /><p className="text-xs leading-5 text-slate-500">You can remove or change this code before creating your account. Code validity is checked securely during signup.</p></div>}
      {accountType === "student" && <div className="grid gap-1.5"><label className="text-sm font-medium text-slate-700" htmlFor="ambassadorTrackingCode">Campus Ambassador invitation <span className="font-normal text-slate-500">(optional)</span></label><Input autoComplete="off" defaultValue={initialAmbassadorCode} id="ambassadorTrackingCode" maxLength={36} name="ambassadorTrackingCode" spellCheck={false} /><p className="text-xs leading-5 text-slate-500">This invitation is rechecked against current programme settings during account creation.</p></div>}
      <FormFeedback state={state} />
      <SubmitButton pending={pending}>Create account</SubmitButton>
      <p className="text-center text-xs leading-5 text-slate-500">
        By continuing, you agree to use an email address you control. We’ll send a confirmation link before sign-in.
      </p>
    </form>
  );
}

function LoginForm({ nextPath }: { nextPath: string }) {
  const [state, action, pending] = useActionState(signInAction, initialState);
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="grid gap-5">
      <input name="next" type="hidden" value={nextPath} />
      <FormField htmlFor="email" label="Email address">
        <Input autoComplete="email" id="email" name="email" onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required type="email" value={email} />
      </FormField>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-4">
          <label className="text-sm font-medium text-slate-700" htmlFor="password">Password</label>
          <Link className="text-xs font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/forgot-password">Forgot password?</Link>
        </div>
        <Input
          autoComplete="current-password"
          id="password"
          name="password"
          required
          type="password"
        />
      </div>
      <FormFeedback state={state} />
      <SubmitButton pending={pending}>Log in</SubmitButton>
      <p className="text-center text-sm text-slate-600">
        Need a new confirmation? <Link className="font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/signup/resend">Resend email</Link>
      </p>
    </form>
  );
}

function ResendConfirmationForm({ accountType, initialEmail, resendCooldownUntil }: { accountType: AccountType; initialEmail: string; resendCooldownUntil: string }) {
  const [state, action, pending] = useActionState(resendConfirmationAction, initialState);
  const [cooldownUntil, setCooldownUntil] = useState(() => Number(resendCooldownUntil) || 0);
  const [cooldown, setCooldown] = useState(resendCooldownUntil ? 60 : 0);

  useEffect(() => {
    if (!cooldownUntil) return;
    let interval: number | null = null;
    const refresh = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldown(remaining);
      if (remaining === 0 && interval !== null) window.clearInterval(interval);
    };
    interval = window.setInterval(refresh, 1000);
    const immediate = window.setTimeout(refresh, 0);
    return () => {
      if (interval !== null) window.clearInterval(interval);
      window.clearTimeout(immediate);
    };
  }, [cooldownUntil]);

  function startCooldown() {
    setCooldownUntil(Date.now() + 60_000);
    setCooldown(60);
  }

  return (
    <form action={action} className="grid gap-5" onSubmit={startCooldown}>
      <input name="accountType" type="hidden" value={accountType} />
      <Field autoComplete="email" defaultValue={initialEmail} label="Email address" name="email" placeholder="you@example.com" type="email" />
      <FormFeedback state={state} />
      {cooldown > 0 && <p aria-live="polite" className="text-xs text-slate-500">You can request another email in {cooldown} seconds.</p>}
      <Button className="min-h-12 w-full px-5 py-3" disabled={pending || cooldown > 0} type="submit">
        {pending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend confirmation"}
      </Button>
    </form>
  );
}

function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initialState);

  return (
    <form action={action} className="grid gap-5">
      <Field autoComplete="email" label="Email address" name="email" placeholder="you@example.com" type="email" />
      <FormFeedback state={state} />
      <SubmitButton pending={pending}>Send reset instructions</SubmitButton>
    </form>
  );
}

function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, initialState);

  return (
    <form action={action} className="grid gap-5">
      <Field autoComplete="new-password" label="New password" minLength={12} name="password" placeholder="At least 12 characters" type="password" />
      <Field autoComplete="new-password" label="Confirm new password" minLength={12} name="confirmPassword" placeholder="Enter the same password again" type="password" />
      <FormFeedback state={state} />
      <SubmitButton pending={pending}>Save new password</SubmitButton>
    </form>
  );
}
