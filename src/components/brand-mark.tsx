import Link from "next/link";

type BrandMarkProps = {
  href?: string;
  compact?: boolean;
  light?: boolean;
};

export function BrandMark({ href = "/", compact = false, light = false }: BrandMarkProps) {
  return (
    <Link
      className={`inline-flex items-center gap-3 rounded-lg ${light ? "text-white" : "text-brand-ink"}`}
      href={href}
    >
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-[14px] bg-gradient-to-br from-brand-rich to-brand-forest text-lg font-semibold text-white shadow-[0_8px_20px_rgb(5_38_31_/_0.2)]">
        Z
      </span>
      {!compact && <span className="text-[1.15rem] font-semibold tracking-[-0.04em]">Zevunio</span>}
      <span className="sr-only">{compact ? "Zevunio home" : "home"}</span>
    </Link>
  );
}
