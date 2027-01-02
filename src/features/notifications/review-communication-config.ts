function selectedQaPorts(env: NodeJS.ProcessEnv = process.env) {
  const profile = env.ZEVUNIO_QA_PROFILE ?? "phase41";
  if (profile === "phase41") return { api: "56321", app: "3300" };
  if (profile === "phase81") return { api: "57321", app: "3400" };
  if (profile === "phase9e1") return { api: "58321", app: "3500" };
  return null;
}

export function isIsolatedQaSupabaseUrl(value: string | undefined, env: NodeJS.ProcessEnv = process.env) {
  if (!value) return false;
  const ports = selectedQaPorts(env);
  if (!ports) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname) && url.port === ports.api;
  } catch {
    return false;
  }
}

export function isIsolatedQaAppOrigin(value: string | undefined, env: NodeJS.ProcessEnv = process.env) {
  const ports = selectedQaPorts(env);
  if (!value || !ports) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname)
      && url.port === ports.app && url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export type ReviewProviderStatus = { email: string; telegram: string; whatsapp: string };

export function isTelegramLinkingConfigured(env: NodeJS.ProcessEnv = process.env) {
  const username = env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "") ?? "";
  return env.ZEVUNIO_TELEGRAM_LINKING_ENABLED === "true"
    && env.ZEVUNIO_TELEGRAM_WEBHOOK_ENABLED === "true"
    && /^[A-Za-z0-9_]{5,32}$/.test(username)
    && /^[A-Za-z0-9_-]{32,256}$/.test(env.TELEGRAM_WEBHOOK_SECRET_TOKEN ?? "");
}

export function isTelegramDeliveryConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(/^[0-9]+:[A-Za-z0-9_-]{20,}$/.test(env.TELEGRAM_BOT_TOKEN ?? "") && env.ZEVUNIO_TELEGRAM_SEND_ENABLED === "true"
    && env.ZEVUNIO_EXTERNAL_DELIVERY_APPROVED === "true");
}

export function getReviewProviderStatus(env: NodeJS.ProcessEnv = process.env): ReviewProviderStatus {
  const qa = isIsolatedQaSupabaseUrl(env.NEXT_PUBLIC_SUPABASE_URL, env) && isIsolatedQaAppOrigin(env.NEXT_PUBLIC_APP_URL, env);
  const brevoConfigured = Boolean(env.BREVO_API_KEY && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.BREVO_SENDER_EMAIL ?? ""));
  const brevoEnabled = brevoConfigured && env.ZEVUNIO_BREVO_ENABLED === "true" && env.ZEVUNIO_EXTERNAL_DELIVERY_APPROVED === "true";
  const telegramDeliveryConfigured = isTelegramDeliveryConfigured(env);
  return {
    email: qa ? "Local Mailpit is used for synthetic QA. Brevo delivery is disabled." : brevoEnabled
      ? "Brevo transactional delivery is enabled by server configuration."
      : brevoConfigured ? "Brevo credentials are configured, but external delivery remains disabled."
        : "Brevo is not configured. Production email remains disabled.",
    telegram: telegramDeliveryConfigured ? "Telegram delivery is enabled by server configuration."
      : "Telegram Bot API delivery is disabled by default. Linking requires separately approved webhook configuration.",
    whatsapp: "Manual click-to-chat is available only for verified, consented organisation contacts. Automatic WhatsApp delivery is disabled.",
  };
}
