"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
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
  const accountType = readString(formData, "accountType") === "organiser" ? "organiser" : "student";
  const email = readString(formData, "email").toLowerCase();
  const password = formData.get("password");
  const confirmPassword = formData.get("confirmPassword");
  const cookieStore = await cookies();
  const cookieTrackingCode = cookieStore.get("zevunio_ambassador_tracking")?.value ?? "";
  const submittedTrackingCode = readString(formData, "ambassadorTrackingCode").toLowerCase();
  let trackingCode = "";
  if (submittedTrackingCode) {
    if (/^[a-f0-9]{36}$/.test(submittedTrackingCode)) trackingCode = submittedTrackingCode;
  } else if (!formData.has("ambassadorTrackingCode")) {
    trackingCode = cookieTrackingCode;
  }
  const submittedReferralCode = readString(formData, "referralCode").toUpperCase();
  const referralCode = accountType === "student" && /^ZEV-[A-F0-9]{16}$/.test(submittedReferralCode)
    ? submittedReferralCode
    : "";

  if (accountType === "student" && submittedTrackingCode && !/^[a-f0-9]{36}$/.test(submittedTrackingCode)) {
    return { error: "Enter a valid Campus Ambassador invitation code or clear that field." };
  }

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

  const firstStep = accountType === "organiser" ? "/onboarding/organiser" : "/onboarding/student";
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // This is an untrusted referral hint only. The Auth INSERT trigger
        // resolves it against a current code and stores immutable attribution;
        // it never grants a role or changes account permissions.
        data: {
          display_name: fullName,
          ...(referralCode ? { zevunio_referral_code: referralCode } : {}),
          ...(accountType === "student" && /^[a-f0-9]{36}$/.test(trackingCode)
            ? { zevunio_ambassador_tracking_code: trackingCode }
            : {}),
        },
        // Account type is used only as a post-confirmation route preference. The
        // database always provisions the baseline student role and never trusts it.
        emailRedirectTo: createAuthCallbackUrl(firstStep),
      },
    });

    if (error) {
      // GoTrue returns a specific duplicate code in local development. Treat
      // that case like a neutral acknowledgement so the page response does not
      // reveal whether an address already has an account. Do not mask unrelated
      // provider or transport failures as a successful sign-up.
      const duplicateAccount = error.code === "user_already_exists" || error.code === "email_exists";
      if (!duplicateAccount) {
        return { error: "We couldn’t start your sign-up request right now. Please try again shortly." };
      }
    }
  } catch {
    return { error: "We couldn’t start your sign-up request right now. Please try again shortly." };
  }

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: 15 * 60,
    path: "/signup",
  };
  cookieStore.delete("zevunio_ambassador_tracking");
  cookieStore.delete("zevunio_ambassador_referral");
  cookieStore.set("zevunio_signup_email", email, cookieOptions);
  cookieStore.set("zevunio_signup_account_type", accountType, cookieOptions);
  redirect("/signup/check-email");
}

export async function resendConfirmationAction(_previousState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();

  if (!emailPattern.test(email)) {
    return { error: "Enter a valid email address." };
  }

  const cookieStore = await cookies();
  const cooldownUntil = Number(cookieStore.get("zevunio_resend_cooldown_until")?.value ?? 0);
  if (Number.isFinite(cooldownUntil) && cooldownUntil > Date.now()) {
    return { error: "Please wait a little before requesting another email." };
  }

  const accountType = readString(formData, "accountType") === "organiser" ? "organiser" : "student";
  const nextPath = accountType === "organiser" ? "/onboarding/organiser" : "/onboarding/student";
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: createAuthCallbackUrl(nextPath) },
    });
    // GoTrue errors can distinguish confirmed, pending and unknown accounts.
    // Keep the outcome enumeration-safe and use the local cooldown either way.
    if (error) {
      cookieStore.set("zevunio_resend_cooldown_until", String(Date.now() + 60_000), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60,
        path: "/signup",
      });
      return { message: "If a confirmation is available for this address, it will arrive shortly." };
    }
  } catch {
    return { error: "We couldn’t send that request right now. Please try again shortly." };
  }

  cookieStore.set("zevunio_resend_cooldown_until", String(Date.now() + 60_000), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60,
    path: "/signup",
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
