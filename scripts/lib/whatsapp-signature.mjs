import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyMetaSignature(rawBody, headerValue, appSecret) {
  if (!(rawBody instanceof Uint8Array) || typeof headerValue !== "string" || !headerValue.startsWith("sha256=") || !appSecret) return false;
  const supplied = headerValue.slice(7);
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  const actual = Buffer.from(supplied, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
