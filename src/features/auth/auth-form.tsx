"use client";

import Link from "next/link";
import { useActionState } from "react";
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
};

const initialState: AuthActionState = {};

function Field({
  autoComplete,
  label,
  minLength,
  name,
  placeholder,
  required = true,
  type = "text",
}: {
  autoComplete?: string;
  label: string;
  minLength?: number;
  name: string;
  placeholder?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <FormField htmlFor={name} label={label}>
      <Input
        autoComplete={autoComplete}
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

export function AuthForm({ mode, accountType = "student", nextPath = "/dashboard" }: AuthFormProps) {
  if (mode === "signup") {
    return <SignupForm accountType={accountType} />;
  }

  if (mode === "login") {
    return <LoginForm nextPath={nextPath} />;
  }

  if (mode === "resend") {
    return <ResendConfirmationForm />;
  }

  if (mode === "forgot") {
    return <ForgotPasswordForm />;
  }

  return <ResetPasswordForm />;
}

function SignupForm({ accountType }: { accountType: AccountType }) {
  const [state, action, pending] = useActionState(signUpAction, initialState);

  return (
    <form action={action} className="grid gap-5">
      <input name="accountType" type="hidden" value={accountType} />
      <Field autoComplete="name" label="Full name" name="fullName" placeholder="The name you go by" />
      <Field autoComplete="email" label="Email address" name="email" placeholder="you@example.com" type="email" />
      <Field autoComplete="new-password" label="Password" minLength={12} name="password" placeholder="At least 12 characters" type="password" />
      <Field autoComplete="new-password" label="Confirm password" minLength={12} name="confirmPassword" placeholder="Enter the same password again" type="password" />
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

  return (
    <form action={action} className="grid gap-5">
      <input name="next" type="hidden" value={nextPath} />
      <Field autoComplete="email" label="Email address" name="email" placeholder="you@example.com" type="email" />
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-4">
          <label className="text-sm font-medium text-slate-700" htmlFor="password">Password</label>
          <Link className="text-xs font-semibold text-brand-primary hover:text-violet-800" href="/forgot-password">Forgot password?</Link>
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
        Need a new confirmation? <Link className="font-semibold text-brand-primary hover:text-violet-800" href="/signup/resend">Resend email</Link>
      </p>
    </form>
  );
}

function ResendConfirmationForm() {
  const [state, action, pending] = useActionState(resendConfirmationAction, initialState);

  return (
    <form action={action} className="grid gap-5">
      <Field autoComplete="email" label="Email address" name="email" placeholder="you@example.com" type="email" />
      <FormFeedback state={state} />
      <SubmitButton pending={pending}>Resend confirmation</SubmitButton>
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
