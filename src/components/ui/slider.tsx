"use client";
import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
    showThumb?: boolean;
    /** Track thickness. "thin" for the mini player, "thick" for the full player. */
    size?: "thin" | "thick";
  }
>(({ className, showThumb = true, size = "thin", ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none select-none items-center group cursor-pointer",
      size === "thick" ? "h-5" : "h-4",
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track
      className={cn(
        "relative w-full grow overflow-hidden rounded-full bg-white/15 transition-[height]",
        size === "thick" ? "h-1.5 group-hover:h-2" : "h-1 group-hover:h-1.5",
      )}
    >
      <SliderPrimitive.Range className="absolute h-full rounded-full bg-white group-hover:bg-[linear-gradient(90deg,var(--color-accent),var(--color-accent-2))]" />
    </SliderPrimitive.Track>
    {showThumb && (
      <SliderPrimitive.Thumb
        aria-label="Position"
        className={cn(
          "block rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.5)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40",
          size === "thick" ? "h-4 w-4" : "h-3 w-3",
        )}
      />
    )}
  </SliderPrimitive.Root>
));
Slider.displayName = "Slider";
