import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: "div" | "section";
};

export function Card({ as: Element = "section", className = "", ...props }: CardProps) {
  return <Element className={`rounded-3xl border border-slate-200 bg-white shadow-sm ${className}`} {...props} />;
}
