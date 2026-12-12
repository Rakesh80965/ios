"use client";
import Link from "next/link";
import type { Playlist } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Cover } from "@/components/ui/cover";
import { PlayCollectionButton } from "@/components/cards/play-collection";

export function PlaylistCard({ playlist, className }: { playlist: Playlist; className?: string }) {
  return (
    <Link
      href={`/playlist/${playlist.id}`}
      className={cn("group block rounded-2xl p-2.5 transition-colors hover:bg-white/[0.06]", className)}
    >
      <div className="relative">
        <Cover
          src={playlist.image}
          alt={playlist.name}
          className="aspect-square w-full shadow-[0_14px_30px_-14px_rgba(0,0,0,0.8)]"
          rounded="rounded-xl"
          imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.05]"
        />
        <PlayCollectionButton
          kind="playlist"
          id={playlist.id}
          className="absolute right-2 bottom-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300"
        />
      </div>
      <div className="mt-2.5 px-0.5">
        <div className="text-[14px] font-semibold truncate">{playlist.name}</div>
        <div className="text-[12.5px] text-text-muted line-clamp-2 mt-0.5">
          {playlist.subtitle || (playlist.songCount ? `${playlist.songCount} songs` : "Playlist")}
        </div>
      </div>
    </Link>
  );
}
