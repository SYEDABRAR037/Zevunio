import { forwardRef, type InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className = "", ...props }, ref) {
  return (
    <input
      className={`min-h-12 w-full rounded-xl border border-brand-border bg-white px-3.5 text-base text-brand-ink shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-brand-primary focus:ring-4 focus:ring-brand-pale ${className}`}
      ref={ref}
      {...props}
    />
  );
});
