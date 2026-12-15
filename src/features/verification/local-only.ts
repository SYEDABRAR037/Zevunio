export function verificationUploadsEnabled() {
  if (process.env.NODE_ENV === "production") return false;
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return false;
  try {
    const url = new URL(configuredUrl);
    return url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname) && url.port === "54321";
  } catch {
    return false;
  }
}
