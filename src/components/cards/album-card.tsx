"use client";
import Link from "next/link";
import type { Album } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Cover } from "@/components/ui/cover";
import { PlayCollectionButton } from "@/components/cards/play-collection";

export function AlbumCard({ album, className }: { album: Album; className?: string }) {
  return (
    <Link
      href={`/album/${album.id}`}
      className={cn("group block rounded-2xl p-2.5 transition-colors hover:bg-white/[0.06]", className)}
    >
      <div className="relative">
        <Cover
          src={album.image}
          alt={album.name}
          className="aspect-square w-full shadow-[0_14px_30px_-14px_rgba(0,0,0,0.8)]"
          rounded="rounded-xl"
          imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.05]"
        />
        <PlayCollectionButton
          kind="album"
          id={album.id}
          className="absolute right-2 bottom-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300"
        />
      </div>
      <div className="mt-2.5 px-0.5">
        <div className="text-[14px] font-semibold truncate">{album.name}</div>
        <div className="text-[12.5px] text-text-muted truncate mt-0.5">
          {album.year ? `${album.year} · ` : ""}
          {album.primaryArtists || "Album"}
        </div>
      </div>
    </Link>
  );
}
