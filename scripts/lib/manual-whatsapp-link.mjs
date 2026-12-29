export function normalizeManualWhatsAppPhone(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/[\s()-]/g, "");
  return /^\+[1-9][0-9]{7,14}$/.test(normalized) ? normalized : null;
}

export function buildManualWhatsAppUrl(phone, message) {
  const normalized = normalizeManualWhatsAppPhone(phone);
  if (!normalized || typeof message !== "string" || !message.trim() || message.length > 1_000
    || /[\u0000-\u001f\u007f]/.test(message)) throw new Error("manual_whatsapp_input_invalid");
  const url = new URL(`https://wa.me/${normalized.slice(1)}`);
  url.searchParams.set("text", message);
  if (url.protocol !== "https:" || url.hostname !== "wa.me" || url.username || url.password) {
    throw new Error("manual_whatsapp_destination_invalid");
  }
  return url.toString();
}
