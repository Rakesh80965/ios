"use client";
import Link from "next/link";
import type { ArtistDetail } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Cover } from "@/components/ui/cover";

export function ArtistCard({
  artist,
  className,
  href,
  caption = "Artist",
}: {
  artist: Pick<ArtistDetail, "id" | "name" | "image">;
  className?: string;
  /** Override the link (e.g. to a search when there's no artist id). */
  href?: string;
  caption?: string;
}) {
  return (
    <Link
      href={href ?? `/artist/${artist.id}`}
      className={cn("group block rounded-2xl p-2.5 text-center transition-colors hover:bg-white/[0.06]", className)}
    >
      <Cover
        src={artist.image}
        alt={artist.name}
        className="aspect-square w-full shadow-[0_14px_30px_-14px_rgba(0,0,0,0.8)]"
        rounded="rounded-full"
        imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.05]"
      />
      <div className="mt-2.5 text-[14px] font-semibold truncate">{artist.name}</div>
      <div className="text-[12.5px] text-text-muted mt-0.5">{caption}</div>
    </Link>
  );
}
