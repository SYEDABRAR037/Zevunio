import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

const CLIENT_IP_HEADER = "x-zevunio-client-ip";
const SIGNATURE_HEADER = "x-zevunio-proxy-signature";
const TIMESTAMP_HEADER = "x-zevunio-proxy-timestamp";
const SIGNATURE_DOMAIN = "zevunio-trusted-proxy-client-ip-v1\0";

export function trustedProxySigningMessage(address: string, timestampSeconds: string): string {
  return `${SIGNATURE_DOMAIN}${address}\0${timestampSeconds}`;
}

/**
 * Accepts client address context only when an ingress that holds the shared
 * proxy key signs the exact canonical IP. Raw X-Forwarded-For/X-Real-IP values
 * are intentionally ignored because clients can supply them directly.
 */
export function trustedProxyClientIp(headers: Headers, proxyKey: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  if (!proxyKey || Buffer.byteLength(proxyKey, "utf8") < 32) return null;
  const address = headers.get(CLIENT_IP_HEADER)?.trim();
  const supplied = headers.get(SIGNATURE_HEADER)?.trim();
  const timestamp = headers.get(TIMESTAMP_HEADER)?.trim();
  if (!address || address.length > 45 || address.includes(",") || address.includes("%") || isIP(address) === 0) return null;
  const family = isIP(address);
  let canonicalAddress = "";
  try {
    canonicalAddress = family === 6
      ? new URL(`http://[${address}]/`).hostname.slice(1, -1).toLowerCase()
      : address;
  } catch {
    return null;
  }
  if (canonicalAddress !== address.toLowerCase()) return null;
  if (!timestamp || !/^\d{10}$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > 60) return null;
  if (!supplied || !/^v1=[a-f0-9]{64}$/.test(supplied)) return null;

  const expected = createHmac("sha256", proxyKey).update(trustedProxySigningMessage(address, timestamp), "utf8").digest();
  const received = Buffer.from(supplied.slice(3), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected) ? address : null;
}
