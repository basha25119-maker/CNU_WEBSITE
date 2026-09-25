import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "outline-light";
type Size = "sm" | "md" | "lg";

const variantClasses: Record<Variant, string> = {
  primary:
    "bg-ink text-cream hover:bg-gold hover:text-ink shadow-[0_8px_24px_-8px_rgba(28,25,23,0.45)]",
  secondary:
    "bg-gold text-white hover:bg-gold-light shadow-[0_8px_24px_-8px_rgba(161,98,7,0.5)]",
  ghost: "bg-transparent text-ink hover:bg-ink/5",
  "outline-light":
    "border border-cream/40 text-cream hover:bg-cream hover:text-ink",
};

const sizeClasses: Record<Size, string> = {
  sm: "text-xs px-4 py-2 tracking-wide",
  md: "text-sm px-6 py-3 tracking-wide",
  lg: "text-base px-8 py-4 tracking-wide",
};

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium uppercase transition-all duration-300 ease-out disabled:opacity-50 disabled:pointer-events-none";

interface CommonProps {
  variant?: Variant;
  size?: Size;
  className?: string;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(base, variantClasses[variant], sizeClasses[size], className)}
      {...props}
    />
  );
}

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  target,
}: CommonProps & { href: string; children: React.ReactNode; target?: string }) {
  return (
    <Link
      href={href}
      target={target}
      className={cn(base, variantClasses[variant], sizeClasses[size], className)}
    >
      {children}
    </Link>
  );
}
