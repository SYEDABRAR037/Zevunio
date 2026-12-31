import type { ReactNode } from "react";

type FormFieldProps = {
  children: ReactNode;
  error?: string;
  hint?: string;
  htmlFor: string;
  label: string;
};

export function FormField({ children, error, hint, htmlFor, label }: FormFieldProps) {
  const hintId = `${htmlFor}-hint`;
  const errorId = `${htmlFor}-error`;

  return (
    <div className="grid gap-2">
      <label className="text-sm font-medium text-slate-700" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <p className="text-xs leading-5 text-slate-500" id={hintId}>{hint}</p>}
      {error && <p className="text-xs leading-5 text-rose-700" id={errorId} role="alert">{error}</p>}
    </div>
  );
}
