"use client";
import Link from "next/link";
import { Mic2 } from "lucide-react";
import type { ArtistDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ArtistCard({ artist, className }: { artist: ArtistDetail; className?: string }) {
  return (
    <Link
      href={`/artist/${artist.id}`}
      className={cn(
        "group surface-card p-3 hover-lift block text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]/60",
        className,
      )}
    >
      <div className="relative aspect-square rounded-full overflow-hidden mb-3 bg-white/4 mx-auto w-[80%]">
        {artist.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artist.image} alt={artist.name} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full grid place-items-center">
            <Mic2 className="h-8 w-8 text-[var(--color-text-muted)]" />
          </div>
        )}
      </div>
      <div className="text-sm font-semibold line-clamp-1">{artist.name}</div>
      <div className="text-xs text-[var(--color-text-muted)] mt-0.5">Artist</div>
    </Link>
  );
}
