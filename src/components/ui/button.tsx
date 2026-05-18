"use client";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]/60 disabled:opacity-50 disabled:pointer-events-none select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-white text-black hover:bg-white/90 active:scale-[0.98] rounded-full",
        accent:
          "bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-accent-2)] text-white hover:opacity-95 active:scale-[0.98] rounded-full accent-glow",
        ghost:
          "text-[var(--color-text)] hover:bg-white/8 rounded-full",
        subtle:
          "bg-white/8 text-[var(--color-text)] hover:bg-white/12 rounded-full",
        outline:
          "border border-white/12 text-[var(--color-text)] hover:bg-white/8 rounded-full",
        icon: "text-[var(--color-text-muted)] hover:text-white rounded-full",
        danger: "bg-[var(--color-danger)] text-white hover:opacity-90 rounded-full",
      },
      size: {
        xs: "h-7 px-3 text-xs",
        sm: "h-8 px-3.5 text-sm",
        md: "h-10 px-5 text-sm",
        lg: "h-12 px-7 text-base",
        iconSm: "h-8 w-8",
        iconMd: "h-10 w-10",
        iconLg: "h-12 w-12",
        iconXl: "h-14 w-14",
      },
    },
    defaultVariants: { variant: "ghost", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
  },
);
Button.displayName = "Button";

export { buttonVariants };
