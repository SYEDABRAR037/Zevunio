import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: "div" | "section";
};

export function Card({ as: Element = "section", className = "", ...props }: CardProps) {
  return <Element className={`rounded-card border border-brand-border bg-white shadow-sm ${className}`} {...props} />;
}
