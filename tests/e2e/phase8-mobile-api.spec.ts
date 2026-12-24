import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./qa-test";
import { getLocalTestCredential } from "./helpers";

test("mobile bearer authentication is verified and remains user-scoped", async ({ request }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey || publishableKey.startsWith("sb_secret_")) {
    throw new Error("The isolated QA public Supabase configuration is unavailable.");
  }

  const invalidTokenResponse = await request.post("/api/verification/student", {
    headers: { Authorization: "Bearer not-a-real-access-token" },
    multipart: {},
  });
  expect(invalidTokenResponse.status()).toBe(401);
  expect(invalidTokenResponse.headers()["cache-control"]).toContain("no-store");

  const credential = getLocalTestCredential("student_verified");
  const supabase = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword(credential);
  expect(error).toBeNull();
  expect(data.session?.access_token).toBeTruthy();
  const response = await request.post("/api/verification/student", {
    headers: { Authorization: `Bearer ${data.session!.access_token}` },
    multipart: {},
  });
  expect(response.status()).toBe(400);
  expect(response.headers()["cache-control"]).toContain("no-store");
  await supabase.auth.signOut();
});
