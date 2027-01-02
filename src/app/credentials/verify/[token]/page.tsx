import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createHmac } from "node:crypto";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { trustedProxyClientIp } from "@/lib/security/trusted-proxy";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = {
  title: "Certificate status | Zevunio",
  robots: { index: false, follow: false, noarchive: true },
};

type RpcClient = { rpc(name: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { message: string } | null }> };
const statusSchema = (value: unknown): { valid: boolean; rate_limited?: boolean; issuer?: string; certificate_type?: string; programme?: string; issue_date?: string; recipient?: string | null } | null => {
  if (!value || typeof value !== "object" || Array.isArray(value) || !("valid" in value) || typeof value.valid !== "boolean") return null;
  const data = value as Record<string, unknown>;
  if (!data.valid) return { valid: false, rate_limited: data.rate_limited === true };
  if ([data.issuer, data.certificate_type, data.programme, data.issue_date].some((entry) => typeof entry !== "string")) return null;
  if (data.recipient !== null && typeof data.recipient !== "string") return null;
  return { valid: true, issuer: data.issuer as string, certificate_type: data.certificate_type as string, programme: data.programme as string, issue_date: data.issue_date as string, recipient: data.recipient as string | null };
};

export default async function PublicAmbassadorCertificateStatusPage(props: PageProps<"/credentials/verify/[token]">) {
  const { token } = await props.params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  const address = trustedProxyClientIp(await headers(), process.env.ZEVUNIO_TRUSTED_PROXY_HMAC_KEY);
  const serverKey = process.env.SUPABASE_SECRET_KEY;
  const rateLimitKey = process.env.ZEVUNIO_RATE_LIMIT_HMAC_KEY;
  if (!address || !serverKey?.startsWith("sb_secret_") || !rateLimitKey || Buffer.byteLength(rateLimitKey, "utf8") < 32) return <main className="mx-auto max-w-2xl px-4 py-16"><Card role="alert" className="p-6"><h1 className="text-xl font-semibold text-brand-ink">Certificate status is unavailable</h1><p className="mt-2 text-sm text-slate-600">Secure verification is not configured for this request.</p></Card></main>;
  const rateKey = createHmac("sha256", rateLimitKey).update(`zevunio-certificate-verification-v1\0${address}`).digest();
  const supabase = createSupabaseAdminClient();
  const result = await (supabase as unknown as RpcClient).rpc("verify_campus_ambassador_certificate", { p_token: token, p_rate_key: `\\x${rateKey.toString("hex")}` });
  if (result.error) return <main className="mx-auto max-w-2xl px-4 py-16"><Card role="alert" className="p-6"><h1 className="text-xl font-semibold text-brand-ink">Certificate status is unavailable</h1><p className="mt-2 text-sm text-slate-600">Please try again later. No certificate details were disclosed.</p></Card></main>;
  const status = statusSchema(result.data);
  if (!status) return <main className="mx-auto max-w-2xl px-4 py-16"><Card role="alert" className="p-6"><h1 className="text-xl font-semibold text-brand-ink">Certificate status is unavailable</h1><p className="mt-2 text-sm text-slate-600">The returned status could not be validated.</p></Card></main>;
  if (status.rate_limited) return <main className="mx-auto max-w-2xl px-4 py-16"><Card role="status" className="p-6"><h1 className="text-xl font-semibold text-brand-ink">Too many verification attempts</h1><p className="mt-2 text-sm text-slate-600">Please wait before checking another certificate.</p></Card></main>;
  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-16">
    <meta name="referrer" content="no-referrer" />
    <header><p className="text-sm font-bold tracking-wide text-brand-forest">ZEVUNIO</p><h1 className="mt-2 text-3xl font-semibold text-brand-ink">Certificate status</h1></header>
    {!status.valid ? <Card className="border-amber-200 bg-amber-50 p-6"><p className="flex items-center gap-2 font-semibold text-amber-950"><ShieldCheck aria-hidden="true" className="size-5"/>This certificate could not be verified</p><p className="mt-2 text-sm leading-6 text-amber-900">The link may have expired, been revoked, or been disabled by its holder. This page does not expose private profile or verification information.</p></Card> : <Card className="border-emerald-200 bg-emerald-50 p-6"><p className="flex items-center gap-2 font-semibold text-emerald-950"><BadgeCheck aria-hidden="true" className="size-5"/>Current issued status confirmed</p><dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Issuer</dt><dd className="mt-1 text-emerald-950">{status.issuer}</dd></div><div><dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Certificate type</dt><dd className="mt-1 capitalize text-emerald-950">{status.certificate_type?.replaceAll("_", " ")}</dd></div><div><dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Programme</dt><dd className="mt-1 text-emerald-950">{status.programme}</dd></div><div><dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Issue date</dt><dd className="mt-1 text-emerald-950">{status.issue_date}</dd></div>{status.recipient && <div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Holder display name</dt><dd className="mt-1 text-emerald-950">{status.recipient}</dd></div>}</dl><p className="mt-5 text-xs leading-5 text-emerald-900">This check confirms only that Zevunio currently records the credential as issued. It is not an academic credential, college endorsement, employment guarantee, or proof of identity.</p></Card>}
    <p className="text-xs leading-5 text-slate-500">The holder can revoke the public verification link. Do not copy or redistribute it without their consent.</p>
  </main>;
}
