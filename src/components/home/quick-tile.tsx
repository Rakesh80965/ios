"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickTileProps {
  href: string;
  label: string;
  title: string;
  subtitle: string;
  /** Either an image URL (album art) or an emoji glyph. */
  image?: string;
  emoji?: string;
  /** Tailwind gradient classes (from-X via-Y to-Z) for the backdrop. */
  tint: string;
}

/**
 * Big 3D-feeling navigation tile for the Home hero. Larger than the original
 * 80x80 + text layout: full-height gradient backdrop, large artwork on left,
 * subtle inner highlight, drop shadow that lifts on hover, animated chevron.
 */
export function QuickTile({
  href,
  label,
  title,
  subtitle,
  image,
  emoji,
  tint,
}: QuickTileProps) {
  return (
    <Link
      href={href}
      className="group relative overflow-hidden rounded-2xl border border-white/8 surface-card hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      {/* Saturated gradient backdrop — sits behind everything and gives the tile color */}
      <div
        className={cn(
          "absolute inset-0 bg-linear-to-br opacity-100 transition-opacity duration-500 group-hover:opacity-100",
          tint,
        )}
      />
      {/* Light vignette on top + dark fade on bottom to make text readable */}
      <div className="absolute inset-0 bg-linear-to-b from-white/5 via-transparent to-black/40" />
      {/* Subtle radial highlight in the top-left for depth */}
      <div
        className="absolute -top-12 -left-10 h-32 w-32 rounded-full opacity-50 blur-2xl"
        style={{ background: "radial-gradient(circle, rgba(255,255,255,0.35), transparent 70%)" }}
      />

      <div className="relative flex items-center gap-3 p-2.5 pr-10">
        {/* Artwork / emoji panel */}
        <div className="relative h-14 w-14 rounded-lg overflow-hidden shrink-0 shadow-[0_6px_14px_-4px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.15)] ring-1 ring-black/20">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt=""
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            />
          ) : (
            <div className="absolute inset-0 grid place-items-center text-2xl bg-black/20">
              {emoji}
            </div>
          )}
        </div>

        {/* Text */}
        <div className="min-w-0 flex-1">
          <div className="text-[9px] uppercase tracking-[0.16em] font-semibold text-white/75 mb-0.5">
            {label}
          </div>
          <div className="text-sm font-semibold tracking-tight text-white drop-shadow-sm truncate">
            {title}
          </div>
          <div className="text-[11px] text-white/70 truncate mt-0.5">
            {subtitle}
          </div>
        </div>

        {/* Chevron arrow indicator */}
        <div className="absolute top-2 right-2 h-6 w-6 grid place-items-center rounded-full bg-black/30 backdrop-blur text-white/70 group-hover:text-white group-hover:bg-black/50 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
          <ArrowUpRight className="h-3 w-3" />
        </div>
      </div>
    </Link>
  );
}
