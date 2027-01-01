import QRCode from "qrcode";
import Image from "next/image";

export async function AmbassadorQrCode({ url, label }: { url: string; label: string }) {
  const image = await QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 4,
    width: 384,
    color: { dark: "#05261F", light: "#FFFFFF" },
  });
  return <figure className="mt-4 w-fit rounded-xl border border-slate-200 bg-white p-3">
    <Image src={image} width={192} height={192} unoptimized alt={`QR code for ${label}. Scan it to open the Zevunio tracking link.`} className="size-40 sm:size-48"/>
    <figcaption className="mt-2 max-w-48 text-center text-xs text-slate-600">Scan to open this Zevunio link</figcaption>
    <a href={image} download="zevunio-campus-link.png" className="mt-2 inline-flex min-h-9 w-full items-center justify-center rounded-lg border border-slate-300 px-2 text-sm font-semibold text-brand-ink">Download QR image</a>
  </figure>;
}
