"use server";

import { redirect } from "next/navigation";
import { createAuthCallbackUrl, getSafeReturnPath } from "@/lib/auth/redirects";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error?: string;
  message?: string;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const strongPasswordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,}$/;

function readString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function signInAction(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();
  const password = formData.get("password");

  if (!emailPattern.test(email) || typeof password !== "string" || password.length < 1) {
    return { error: "Enter a valid email and password." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "We couldn’t sign you in. Check your email and password, then try again." };
  }

  const { data, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !data?.claims?.sub) {
    await supabase.auth.signOut();
    return { error: "We couldn’t verify this session. Please try again." };
  }

  redirect(getSafeReturnPath(formData.get("next")));
}

export async function signUpAction(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const fullName = readString(formData, "fullName");
  const accountType = readString(formData, "accountType");
  const email = readString(formData, "email").toLowerCase();
  const password = formData.get("password");
  const confirmPassword = formData.get("confirmPassword");

  if (fullName.length < 2 || fullName.length > 100) {
    return { error: "Enter your name using 2 to 100 characters." };
  }

  if (!emailPattern.test(email)) {
    return { error: "Enter a valid email address." };
  }

  if (typeof password !== "string" || !strongPasswordPattern.test(password)) {
    return { error: "Use at least 12 characters with an uppercase letter, lowercase letter, and number." };
  }

  if (password !== confirmPassword) {
    return { error: "The passwords don’t match." };
  }

  const supabase = await createSupabaseServerClient();
  const firstStep = accountType === "organiser" ? "/onboarding/organiser" : "/onboarding/student";
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: fullName },
      // Account type is used only as a post-confirmation route preference. The
      // database always provisions the baseline student role and never trusts it.
      emailRedirectTo: createAuthCallbackUrl(firstStep),
    },
  });

  if (error) {
    return { message: "If an account can be created for this address, a confirmation email will arrive shortly." };
  }

  redirect("/signup/check-email");
}

export async function resendConfirmationAction(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();

  if (!emailPattern.test(email)) {
    return { error: "Enter a valid email address." };
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: createAuthCallbackUrl("/dashboard") },
  });

  return { message: "If a confirmation is available for this address, it will arrive shortly." };
}

export async function forgotPasswordAction(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();

  if (!emailPattern.test(email)) {
    return { error: "Enter a valid email address." };
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: createAuthCallbackUrl("/reset-password"),
  });

  return { message: "If an account uses this address, password reset instructions will arrive shortly." };
}

export async function updatePasswordAction(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const password = formData.get("password");
  const confirmPassword = formData.get("confirmPassword");

  if (typeof password !== "string" || !strongPasswordPattern.test(password)) {
    return { error: "Use at least 12 characters with an uppercase letter, lowercase letter, and number." };
  }

  if (password !== confirmPassword) {
    return { error: "The passwords don’t match." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !data?.claims?.sub) {
    return { error: "This reset link is invalid or expired. Request a new one to continue." };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: "We couldn’t update the password. Request a new reset link and try again." };
  }

  redirect("/login?passwordUpdated=1");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}
