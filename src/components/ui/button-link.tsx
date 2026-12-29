import Link from "next/link";
import type { ComponentProps } from "react";
import { buttonClassName } from "@/components/ui/button";

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: "primary" | "secondary" | "quiet";
  size?: "default" | "large";
};

export function ButtonLink({
  className = "",
  size = "default",
  variant = "primary",
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={buttonClassName({ className, size, variant })}
      {...props}
    />
  );
}
