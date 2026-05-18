"use client";
import Link from "next/link";
import { Play } from "lucide-react";
import type { Album } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AlbumCard({ album, className }: { album: Album; className?: string }) {
  return (
    <Link
      href={`/album/${album.id}`}
      className={cn(
        "group surface-card p-3 hover-lift block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]/60",
        className,
      )}
    >
      <div className="relative aspect-square rounded-md overflow-hidden mb-3 bg-white/4">
        {album.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={album.image}
            alt={album.name}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
          />
        ) : null}
        <button
          aria-label={`Play ${album.name}`}
          onClick={(e) => {
            e.preventDefault();
            // Album-card play handled by parent via PlayButton intercept; navigate by default.
          }}
          className="absolute right-3 bottom-3 h-11 w-11 rounded-full bg-[var(--color-accent)] text-white grid place-items-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-lg accent-glow"
        >
          <Play className="h-5 w-5 fill-white" />
        </button>
      </div>
      <div className="px-1">
        <div className="text-sm font-semibold line-clamp-1">{album.name}</div>
        <div className="text-xs text-[var(--color-text-muted)] line-clamp-1 mt-0.5">
          {album.year ? `${album.year} • ` : ""}
          {album.primaryArtists}
        </div>
      </div>
    </Link>
  );
}
