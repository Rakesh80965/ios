"use client";
import * as React from "react";
import { Music2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Artwork with a graceful placeholder for missing or broken images. */
export function Cover({
  src,
  alt = "",
  className,
  imgClassName,
  rounded = "rounded-lg",
  eager,
}: {
  src?: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
  rounded?: string;
  eager?: boolean;
}) {
  const [broken, setBroken] = React.useState(false);
  React.useEffect(() => setBroken(false), [src]);
  return (
    <div className={cn("relative overflow-hidden bg-white/[0.05] shrink-0", rounded, className)}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
          className={cn("absolute inset-0 h-full w-full object-cover", imgClassName)}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-linear-to-br from-white/[0.06] to-white/[0.02]">
          <Music2 className="h-1/3 w-1/3 max-h-8 max-w-8 text-white/25" />
        </div>
      )}
    </div>
  );
}

/** 2×2 collage of covers (falls back to a single cover when there are fewer than four). */
export function Mosaic({
  images,
  className,
  rounded = "rounded-lg",
}: {
  images: string[];
  className?: string;
  rounded?: string;
}) {
  const unique = Array.from(new Set(images.filter(Boolean)));
  if (unique.length < 4) return <Cover src={unique[0]} className={className} rounded={rounded} />;
  return (
    <div className={cn("relative grid grid-cols-2 grid-rows-2 overflow-hidden shrink-0", rounded, className)}>
      {unique.slice(0, 4).map((src) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ))}
    </div>
  );
}
