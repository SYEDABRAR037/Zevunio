import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ButtonSize = "default" | "large";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand-primary-contrast text-white shadow-sm hover:bg-violet-700",
  secondary: "border border-slate-200 bg-white text-brand-ink shadow-sm hover:border-slate-300 hover:bg-slate-50",
  quiet: "text-brand-ink hover:bg-slate-100",
  danger: "bg-rose-700 text-white hover:bg-rose-800",
};

export function buttonClassName({
  className = "",
  size = "default",
  variant = "primary",
}: {
  className?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
} = {}) {
  const dimensions = size === "large" ? "min-h-13 px-6 py-3.5 text-base" : "min-h-11 px-4 py-2.5 text-sm";
  return `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60 ${dimensions} ${variants[variant]} ${className}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({ className, size, variant, ...props }: ButtonProps) {
  return <button className={buttonClassName({ className, size, variant })} {...props} />;
}
