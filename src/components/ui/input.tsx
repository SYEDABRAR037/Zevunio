import type { InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className = "", ...props }: InputProps) {
  return (
    <input
      className={`min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-brand-ink shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-brand-primary focus:ring-4 focus:ring-violet-100 ${className}`}
      {...props}
    />
  );
}
