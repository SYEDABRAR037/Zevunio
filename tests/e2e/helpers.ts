import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import type { APIRequestContext } from "@playwright/test";
import type { Database } from "@/types/database.types";

const mailpitUrl = "http://127.0.0.1:54324";

function getLocalSupabaseUrl() {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configured) throw new Error("Local Supabase URL is missing from the test environment.");

  const url = new URL(configured);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "54321") {
    throw new Error("Browser tests refuse to use a non-local Supabase project.");
  }

  return configured;
}

function createLocalAdminClient() {
  const url = getLocalSupabaseUrl();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) throw new Error("The local Supabase secret key is required for test cleanup only.");

  return createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

function getSyntheticUserId(email: string, required = true) {
  if (!/^zevunio-\d+-\d+@example\.invalid$/.test(email)) {
    throw new Error("Database-backed test helpers accept synthetic example.invalid addresses only.");
  }

  const query = `select id from auth.users where email = '${email}' limit 1`;
  const userId = execFileSync("docker", [
    "exec", "supabase_db_Zevunio", "psql", "-U", "postgres", "-d", "postgres", "-Atq",
    "-c", query,
  ], { encoding: "utf8" }).trim();

  if (!userId && !required) return null;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error("Could not find the synthetic local test account.");
  }

  return userId;
}

export async function waitForAuthLink(
  request: APIRequestContext,
  email: string,
  expectedType: "signup" | "recovery",
  receivedAfter = 0,
) {
  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    const listResponse = await request.get(`${mailpitUrl}/api/v1/messages?limit=50`);
    if (!listResponse.ok()) throw new Error("Local Mailpit did not return its message list.");

    const list = await listResponse.json() as {
      messages?: Array<{ ID?: string; To?: unknown; Created?: string }>;
    };
    const matchingMessages = (list.messages ?? [])
      .filter((message) =>
        JSON.stringify(message.To ?? "").toLowerCase().includes(email.toLowerCase())
        && (message.Created ? Date.parse(message.Created) >= receivedAfter : true),
      )
      .sort((first, second) => Date.parse(second.Created ?? "") - Date.parse(first.Created ?? ""));

    for (const message of matchingMessages) {
      if (!message.ID) continue;

      const detailResponse = await request.get(`${mailpitUrl}/api/v1/message/${encodeURIComponent(message.ID)}`);
      if (!detailResponse.ok()) continue;

      const detail = await detailResponse.json() as { HTML?: string; Text?: string };
      const content = `${detail.HTML ?? ""}\n${detail.Text ?? ""}`;
      const links = content.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
      const authLink = links
        .map((link) => link.replaceAll("&amp;", "&").replace(/[),.]$/, ""))
        .find((link) => link.includes("/auth/v1/verify"));

      if (authLink && new URL(authLink).searchParams.get("type") === expectedType) {
        return authLink;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  throw new Error(`No local ${expectedType} email arrived in Mailpit before the timeout.`);
}

export async function deleteSyntheticAccount(email: string) {
  const userId = getSyntheticUserId(email, false);
  if (!userId) return;
  const supabase = createLocalAdminClient();
  const { error: organisationDeleteError } = await supabase.from("organisations").delete().eq("created_by", userId);
  if (organisationDeleteError) throw new Error("Could not remove the synthetic local organisation application.");
  const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
  if (deleteError) throw new Error("Could not remove the synthetic local test account.");
}

export async function getSyntheticAccountRoles(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic test account was not created.");
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error("Could not inspect the synthetic local account role.");

  return data.map(({ role }) => role);
}

export async function getSyntheticProfileName(email: string) {
  const userId = getSyntheticUserId(email);
  if (!userId) throw new Error("Synthetic test account was not created.");
  const supabase = createLocalAdminClient();
  const { data, error } = await supabase.from("profiles").select("display_name").eq("user_id", userId).single();
  if (error) throw new Error("Could not inspect the synthetic local profile.");
  return data.display_name;
}
